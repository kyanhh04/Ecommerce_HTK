import { useMockData } from "./data-source";
import type { ApiErrorBody } from "./types";

const STORAGE_KEY_AUTH = "app_auth_session";
let refreshSessionInFlight: Promise<boolean> | null = null;

interface StoredAuthRecord {
  user?: unknown;
  sessionMode?: "cookie" | "token";
  tokens?: {
    accessToken?: string;
    refreshToken?: string;
  };
}

function readStoredAuth(): StoredAuthRecord | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY_AUTH);
    if (!raw) return null;
    return JSON.parse(raw) as StoredAuthRecord;
  } catch {
    return null;
  }
}

function hasActiveClientSession(parsed: StoredAuthRecord | null): boolean {
  if (!parsed?.user) return false;
  return parsed.sessionMode === "cookie" || Boolean(parsed.tokens?.accessToken);
}

function resolveRequestLocale(): "vi" | "en" {
  if (typeof window === "undefined") return "vi";
  try {
    const saved = localStorage.getItem("app_locale");
    if (saved === "vi" || saved === "en") return saved;
    const match = document.cookie.match(/(?:^|;\s*)locale=([^;]*)/);
    if (match && (match[1] === "vi" || match[1] === "en")) {
      return match[1];
    }
  } catch {
    // Ignore storage/cookie errors
  }
  return "vi";
}

function clearClientAuthSession(): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(STORAGE_KEY_AUTH);
    document.cookie = "accessToken=; path=/; max-age=0; SameSite=Lax";
    window.dispatchEvent(new Event("auth-changed"));
  } catch {
    // Ignore storage errors
  }
}

/**
 * Refreshes the active session via `/v1/auth/refresh-token` (cookie rotation in
 * API mode, or JSON token rotation when a legacy/token session is present).
 * Deduplicates concurrent calls so refresh token rotation only runs once.
 */
export async function refreshAuthSession(force = false): Promise<boolean> {
  if (typeof window === "undefined") return false;
  if (refreshSessionInFlight) return refreshSessionInFlight;

  refreshSessionInFlight = (async () => {
    try {
      const parsed = readStoredAuth();
      const currentRefreshToken = parsed?.tokens?.refreshToken;
      if (currentRefreshToken?.startsWith("mock_") || useMockData) {
        return false;
      }
      if (!force && !hasActiveClientSession(parsed) && !currentRefreshToken) {
        return false;
      }

      const useCookieOnly = !currentRefreshToken || parsed?.sessionMode === "cookie";
      const res = await fetch("/v1/auth/refresh-token", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          "Accept-Language": resolveRequestLocale(),
          "X-Auth-Session": "cookie",
        },
        body: JSON.stringify(
          useCookieOnly ? {} : { refreshToken: currentRefreshToken },
        ),
        cache: "no-store",
      });

      if (!res.ok) {
        clearClientAuthSession();
        return false;
      }

      const data = (await res.json().catch(() => ({}))) as {
        accessToken?: string;
        refreshToken?: string;
      };

      if (data.accessToken && data.refreshToken) {
        localStorage.setItem(
          STORAGE_KEY_AUTH,
          JSON.stringify({
            ...(parsed ?? {}),
            sessionMode: "token",
            tokens: {
              accessToken: data.accessToken,
              refreshToken: data.refreshToken,
            },
          }),
        );
        document.cookie = `accessToken=${encodeURIComponent(
          data.accessToken,
        )}; path=/; max-age=604800; SameSite=Lax`;
        window.dispatchEvent(new Event("auth-changed"));
        return true;
      }

      if (parsed?.user) {
        localStorage.setItem(
          STORAGE_KEY_AUTH,
          JSON.stringify({
            user: parsed.user,
            sessionMode: "cookie",
          }),
        );
        document.cookie = "accessToken=; path=/; max-age=0; SameSite=Lax";
        window.dispatchEvent(new Event("auth-changed"));
      }
      return true;
    } catch {
      return false;
    } finally {
      refreshSessionInFlight = null;
    }
  })();

  return refreshSessionInFlight;
}

/**
 * Legacy helper preserved for callers expecting an access token string on refresh.
 * Returns `null` in HttpOnly cookie mode (use `refreshAuthSession()` instead).
 */
export async function refreshAccessToken(): Promise<string | null> {
  const refreshed = await refreshAuthSession();
  if (!refreshed) return null;
  return readStoredAuth()?.tokens?.accessToken ?? null;
}

/**
 * Wrapper around fetch() that includes HttpOnly session cookies, attaches a
 * bearer token only in mock/legacy token sessions, and refreshes once on 401.
 */
export async function authFetch(
  input: RequestInfo | URL,
  init: RequestInit = {},
): Promise<Response> {
  const headers = new Headers(init.headers);
  if (!headers.has("Accept-Language")) {
    headers.set("Accept-Language", resolveRequestLocale());
  }
  const hasExplicitAuth = headers.has("Authorization");
  if (typeof window !== "undefined" && !hasExplicitAuth) {
    const token = readStoredAuth()?.tokens?.accessToken;
    if (token) headers.set("Authorization", `Bearer ${token}`);
  }

  const credentials: RequestCredentials | undefined =
    typeof window !== "undefined" ? (init.credentials ?? "include") : init.credentials;

  let response = await fetch(input, { ...init, headers, credentials });
  if (response.status === 401 && typeof window !== "undefined") {
    const refreshed = await refreshAuthSession(headers.has("Authorization"));
    if (refreshed) {
      const nextToken = readStoredAuth()?.tokens?.accessToken;
      if (nextToken) {
        headers.set("Authorization", `Bearer ${nextToken}`);
      } else {
        headers.delete("Authorization");
      }
      response = await fetch(input, { ...init, headers, credentials });
    }
  }
  return response;
}

export class GatewayError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: string,
    readonly correlationId?: string,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = "GatewayError";
  }
}

type GatewayOptions = RequestInit & {
  accessToken?: string;
  idempotencyKey?: string;
  revalidateSeconds?: number;
};

export async function gatewayRequest<T>(
  path: `/v1/${string}`,
  options: GatewayOptions = {},
): Promise<T> {
  const {
    accessToken,
    idempotencyKey,
    revalidateSeconds,
    headers: customHeaders,
    ...requestOptions
  } = options;
  const isBrowser = typeof window !== "undefined";
  const base = isBrowser
    ? ""
    : (process.env.GATEWAY_URL ?? "http://localhost:3000");
  const headers = new Headers(customHeaders);

  if (requestOptions.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (accessToken) headers.set("Authorization", `Bearer ${accessToken}`);
  if (idempotencyKey) headers.set("Idempotency-Key", idempotencyKey);
  if (!headers.has("Accept-Language")) {
    headers.set("Accept-Language", resolveRequestLocale());
  }

  const serverCacheInit: RequestInit & { next?: { revalidate: number } } =
    !isBrowser &&
    typeof revalidateSeconds === "number" &&
    revalidateSeconds > 0
      ? { next: { revalidate: revalidateSeconds } }
      : { cache: "no-store" };

  const credentialsInit: RequestInit = isBrowser
    ? { credentials: requestOptions.credentials ?? "include" }
    : {};

  let response: Response;
  try {
    response = await fetch(`${base}${path}`, {
      ...requestOptions,
      ...credentialsInit,
      headers,
      ...serverCacheInit,
    });
  } catch {
    throw new GatewayError(
      "Không thể kết nối API Gateway.",
      503,
      "GATEWAY_UNAVAILABLE",
    );
  }

  if (
    response.status === 401 &&
    isBrowser &&
    !path.startsWith("/v1/auth/refresh-token") &&
    !path.startsWith("/v1/auth/login") &&
    (Boolean(accessToken) || hasActiveClientSession(readStoredAuth()))
  ) {
    const refreshed = await refreshAuthSession(Boolean(accessToken));
    if (refreshed) {
      const nextToken = readStoredAuth()?.tokens?.accessToken;
      if (nextToken) {
        headers.set("Authorization", `Bearer ${nextToken}`);
      } else {
        headers.delete("Authorization");
      }
      try {
        response = await fetch(`${base}${path}`, {
          ...requestOptions,
          ...credentialsInit,
          headers,
          cache: "no-store",
        });
      } catch {
        throw new GatewayError(
          "Không thể kết nối API Gateway.",
          503,
          "GATEWAY_UNAVAILABLE",
        );
      }
    }
  }

  if (!response.ok) {
    const body = (await response
      .json()
      .catch(() => null)) as ApiErrorBody | null;
    throw new GatewayError(
      body?.message ?? `Yêu cầu thất bại (HTTP ${response.status}).`,
      response.status,
      body?.code ?? "HTTP_ERROR",
      body?.correlationId ??
      response.headers.get("X-Correlation-Id") ??
      undefined,
      body?.details,
    );
  }

  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}
