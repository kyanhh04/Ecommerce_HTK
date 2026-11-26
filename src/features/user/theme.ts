import type { ThemeColors, UiTheme } from "./types";
import { useMockData } from "@/lib/api/data-source";

export const DEFAULT_THEME_COLORS: ThemeColors = {
  brandPrimary: "#0F766E",
  brandPrimaryHover: "#115E59",
  purchasePrimary: "#C2410C",
  purchasePrimaryHover: "#9A3412",
  background: "#F8FAFC",
  surface: "#FFFFFF",
  textPrimary: "#0F172A",
  textSecondary: "#475569",
  border: "#CBD5E1",
  brandSubtle: "#CCFBF1",
  success: "#15803D",
  error: "#B91C1C",
  textOnAction: "#FFFFFF",
};

export const DEFAULT_THEME: UiTheme = {
  version: 1,
  colors: DEFAULT_THEME_COLORS,
};

/**
 * Maps User-Service theme color keys to Frontend CSS variable definitions.
 */
export function themeToCssVariables(
  colors: Partial<ThemeColors> = DEFAULT_THEME_COLORS,
): Record<string, string> {
  const merged = { ...DEFAULT_THEME_COLORS, ...colors };
  return {
    "--brand": merged.brandPrimary,
    "--brand-hover": merged.brandPrimaryHover,
    "--buy": merged.purchasePrimary,
    "--buy-hover": merged.purchasePrimaryHover,
    "--background": merged.background,
    "--surface": merged.surface,
    "--text": merged.textPrimary,
    "--muted": merged.textSecondary,
    "--border": merged.border,
    "--brand-soft": merged.brandSubtle,
    "--success": merged.success,
    "--error": merged.error,
    "--text-on-action": merged.textOnAction,

    // Aliases mapped from Backend Theme API (ui-theme)
    "--fe-bg": merged.background,
    "--fe-surface": merged.surface,
    "--fe-line": merged.border,
    "--fe-ink": merged.textPrimary,
    "--fe-muted": merged.textSecondary,
    "--fe-accent": merged.purchasePrimary || merged.brandPrimary,
    "--fe-accent-hover": merged.purchasePrimaryHover || merged.brandPrimaryHover,
  };
}

/**
 * Generates an inline CSS string suitable for a `<style>` tag on `:root` to eliminate FOUC.
 */
export function generateThemeCss(
  colors: Partial<ThemeColors> = DEFAULT_THEME_COLORS,
): string {
  const vars = themeToCssVariables(colors);
  const declarations = Object.entries(vars)
    .map(([key, val]) => `  ${key}: ${val};`)
    .join("\n");
  return `:root {\n${declarations}\n}`;
}

/**
 * Injects CSS variables directly onto document.documentElement at runtime.
 */
export function applyThemeToDom(colors: Partial<ThemeColors>): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  const vars = themeToCssVariables(colors);
  for (const [key, value] of Object.entries(vars)) {
    root.style.setProperty(key, value);
  }
}

/**
 * Fetches the Gateway theme in API mode; mock mode uses the default theme.
 * Supports SSR, ETag conditional requests, and fallback to default theme tokens.
 */
export async function getPublicTheme(options: {
  ifNoneMatch?: string;
} = {}): Promise<{ theme: UiTheme; eTag?: string; notModified?: boolean }> {
  if (useMockData) return { theme: DEFAULT_THEME };

  const base =
    typeof window === "undefined"
      ? (process.env.GATEWAY_URL ?? "http://localhost:3000")
      : "";

  try {
    const headers: Record<string, string> = {
      Accept: "application/json",
      "Accept-Language": "vi",
    };
    if (options.ifNoneMatch) {
      headers["If-None-Match"] = options.ifNoneMatch;
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 3000);

    const response = await fetch(`${base}/v1/public/theme`, {
      headers,
      signal: controller.signal,
      next: { revalidate: 60, tags: ["theme"] },
    });

    clearTimeout(timeoutId);

    const eTag = response.headers.get("ETag") ?? undefined;

    if (response.status === 304) {
      return { theme: DEFAULT_THEME, eTag, notModified: true };
    }

    if (!response.ok) {
      return { theme: DEFAULT_THEME };
    }

    const data = (await response.json()) as UiTheme;
    if (data && data.colors) {
      return {
        theme: {
          version: data.version ?? 1,
          colors: { ...DEFAULT_THEME_COLORS, ...data.colors },
        },
        eTag,
      };
    }

    return { theme: DEFAULT_THEME };
  } catch {
    // Resilient fallback on network timeout/gateway failure
    return { theme: DEFAULT_THEME };
  }
}
