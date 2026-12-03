import type { ApiErrorBody } from "./types";

const STORAGE_KEY_AUTH = "app_auth_session";
let refreshInFlight: Promise<string | null> | null = null;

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
 * Refreshes the access token using the stored refresh token.
 * Deduplicates concurrent calls so refresh token rotation only runs once.
 */
export async function refreshAccessToken(): Promise<string | null> {
  if (typeof window === "undefined") return null;
  if (refreshInFlight) return refreshInFlight;

  refreshInFlight = (async () => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_AUTH);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as {
        user?: unknown;
        tokens?: { accessToken?: string; refreshToken?: string };
      };
      const currentRefreshToken = parsed?.tokens?.refreshToken;
      if (!currentRefreshToken || currentRefreshToken.startsWith("mock_")) {
        return null;
      }

      const res = await fetch("/v1/auth/refresh-token", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Accept-Language": resolveRequestLocale(),
        },
        body: JSON.stringify({ refreshToken: currentRefreshToken }),
        cache: "no-store",
      });

      if (!res.ok) {
        clearClientAuthSession();
        return null;
      }

      const data = (await res.json()) as {
        accessToken?: string;
        refreshToken?: string;
      };
      if (!data.accessToken || !data.refreshToken) {
        clearClientAuthSession();
        return null;
      }

      parsed.tokens = {
        accessToken: data.accessToken,
        refreshToken: data.refreshToken,
      };
      localStorage.setItem(STORAGE_KEY_AUTH, JSON.stringify(parsed));
      document.cookie = `accessToken=${encodeURIComponent(
        data.accessToken,
      )}; path=/; max-age=604800; SameSite=Lax`;
      window.dispatchEvent(new Event("auth-changed"));
      return data.accessToken;
    } catch {
      return null;
    } finally {
      refreshInFlight = null;
    }
  })();

  return refreshInFlight;
}

/**
 * Wrapper around fetch() that automatically refreshes the access token on 401
 * and retries the request once.
 */
export async function authFetch(
  input: RequestInfo | URL,
  init: RequestInit = {},
): Promise<Response> {
  const headers = new Headers(init.headers);
  if (!headers.has("Accept-Language")) {
    headers.set("Accept-Language", resolveRequestLocale());
  }
  if (typeof window !== "undefined" && !headers.has("Authorization")) {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_AUTH);
      const token = raw
        ? (JSON.parse(raw) as { tokens?: { accessToken?: string } })?.tokens
          ?.accessToken
        : undefined;
      if (token) headers.set("Authorization", `Bearer ${token}`);
    } catch {
      // Ignore storage errors
    }
  }

  let response = await fetch(input, { ...init, headers });
  if (response.status === 401 && typeof window !== "undefined") {
    const newToken = await refreshAccessToken();
    if (newToken) {
      headers.set("Authorization", `Bearer ${newToken}`);
      response = await fetch(input, { ...init, headers });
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
  const base =
    typeof window === "undefined"
      ? (process.env.GATEWAY_URL ?? "http://localhost:3000")
      : "";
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
    typeof window === "undefined" &&
    typeof revalidateSeconds === "number" &&
    revalidateSeconds > 0
      ? { next: { revalidate: revalidateSeconds } }
      : { cache: "no-store" };

  let response: Response;
  try {
    response = await fetch(`${base}${path}`, {
      ...requestOptions,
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
    typeof window !== "undefined" &&
    accessToken &&
    !path.startsWith("/v1/auth/refresh-token") &&
    !path.startsWith("/v1/auth/login")
  ) {
    const newToken = await refreshAccessToken();
    if (newToken) {
      headers.set("Authorization", `Bearer ${newToken}`);
      try {
        response = await fetch(`${base}${path}`, {
          ...requestOptions,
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
