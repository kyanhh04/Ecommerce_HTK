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

export const THEME_PREVIEW_MESSAGE_TYPE = "HTK_THEME_PREVIEW" as const;

export const THEME_MIN_CONTRAST_RATIO = 4.5;

const CONTENT_TEXT_TOKENS: ReadonlyArray<keyof ThemeColors> = [
  "textPrimary",
  "textSecondary",
  "brandPrimary",
  "success",
  "error",
];

export const THEME_CONTRAST_PAIRS: ReadonlyArray<
  readonly [keyof ThemeColors, keyof ThemeColors]
> = [
  ...CONTENT_TEXT_TOKENS.flatMap((foreground) =>
    (["background", "surface"] as const).map(
      (background) => [foreground, background] as const,
    ),
  ),
  ["textPrimary", "brandSubtle"],
  ["textSecondary", "brandSubtle"],
  ["brandPrimary", "brandSubtle"],
  ["textOnAction", "brandPrimary"],
  ["textOnAction", "brandPrimaryHover"],
  ["textOnAction", "purchasePrimary"],
  ["textOnAction", "purchasePrimaryHover"],
];

export interface ThemeContrastViolation {
  foreground: keyof ThemeColors;
  background: keyof ThemeColors;
  ratio: number;
  minimumRatio: number;
}

const HEX_COLOR_RE = /^#[0-9a-f]{6}$/i;

/**
 * Validates and normalizes theme colors against `#RRGGBB`, falling back to
 * `DEFAULT_THEME_COLORS` for any missing or potentially unsafe CSS values.
 */
export function sanitizeThemeColors(
  colors: Partial<ThemeColors> = DEFAULT_THEME_COLORS,
): ThemeColors {
  const sanitized = { ...DEFAULT_THEME_COLORS };
  const keys = Object.keys(DEFAULT_THEME_COLORS) as Array<keyof ThemeColors>;
  for (const key of keys) {
    const candidate = typeof colors?.[key] === "string" ? colors[key].trim() : "";
    if (HEX_COLOR_RE.test(candidate)) {
      sanitized[key] = candidate;
    }
  }
  return sanitized;
}

function relativeLuminance(hex: string): number {
  const linear = [1, 3, 5].map((offset) => {
    const component = parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return component <= 0.04045
      ? component / 12.92
      : ((component + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

export function getContrastRatio(foreground: string, background: string): number {
  const first = relativeLuminance(foreground);
  const second = relativeLuminance(background);
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
}

export function getThemeContrastViolations(
  colors: Partial<ThemeColors>,
): ThemeContrastViolation[] {
  const merged = { ...DEFAULT_THEME_COLORS, ...colors };
  const violations: ThemeContrastViolation[] = [];
  for (const [foreground, background] of THEME_CONTRAST_PAIRS) {
    const fg = merged[foreground]?.trim() ?? "";
    const bg = merged[background]?.trim() ?? "";
    if (!HEX_COLOR_RE.test(fg) || !HEX_COLOR_RE.test(bg)) continue;
    const ratio = getContrastRatio(fg, bg);
    if (ratio < THEME_MIN_CONTRAST_RATIO) {
      violations.push({
        foreground,
        background,
        ratio: Number(ratio.toFixed(2)),
        minimumRatio: THEME_MIN_CONTRAST_RATIO,
      });
    }
  }
  return violations;
}

/**
 * Maps User-Service theme color keys to Frontend CSS variable definitions.
 */
export function themeToCssVariables(
  colors: Partial<ThemeColors> = DEFAULT_THEME_COLORS,
): Record<string, string> {
  const merged = sanitizeThemeColors(colors);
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
 * Injects CSS variables directly onto a target Document's root element at runtime.
 */
export function applyThemeToDocument(
  doc: Document | null | undefined,
  colors: Partial<ThemeColors>,
): void {
  if (!doc?.documentElement) return;
  const root = doc.documentElement;
  const vars = themeToCssVariables(colors);
  for (const [key, value] of Object.entries(vars)) {
    root.style.setProperty(key, value);
  }
}

/**
 * Injects CSS variables directly onto document.documentElement at runtime.
 */
export function applyThemeToDom(colors: Partial<ThemeColors>): void {
  if (typeof document === "undefined") return;
  applyThemeToDocument(document, colors);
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
          colors: sanitizeThemeColors(data.colors),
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
