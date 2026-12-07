"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import {
  applyThemeToDom,
  DEFAULT_THEME,
  DEFAULT_THEME_COLORS,
  getPublicTheme,
  THEME_PREVIEW_MESSAGE_TYPE,
} from "./theme";
import { useMockData } from "@/lib/api/data-source";
import { loadRuntimeI18nBundle, useI18n } from "@/lib/i18n/client";
import type { ThemeColors, UiTheme } from "./types";

interface ThemeContextValue {
  theme: UiTheme;
  colors: ThemeColors;
  updateColors: (colors: Partial<ThemeColors>) => void;
  resetColors: () => void;
  isCustomized: boolean;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

interface ThemeProviderProps {
  children: React.ReactNode;
  initialTheme?: UiTheme;
}

export function ThemeProvider({
  children,
  initialTheme = DEFAULT_THEME,
}: ThemeProviderProps) {
  const { locale } = useI18n();
  const [theme, setTheme] = useState<UiTheme>(initialTheme);
  const [isCustomized, setIsCustomized] = useState(false);

  useEffect(() => {
    document.documentElement.lang = locale;
    void loadRuntimeI18nBundle(locale);
  }, [locale]);

  useEffect(() => {
    // Sync to DOM when mounted or theme prop changes
    applyThemeToDom(theme.colors);
  }, [theme]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const handleMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      const data = event.data as
        | { type?: string; colors?: Partial<ThemeColors> }
        | null
        | undefined;
      if (data?.type !== THEME_PREVIEW_MESSAGE_TYPE || !data.colors) return;
      setTheme((prev) => {
        const mergedColors = { ...prev.colors, ...data.colors };
        applyThemeToDom(mergedColors);
        return { ...prev, colors: mergedColors };
      });
      setIsCustomized(true);
    };
    window.addEventListener("message", handleMessage);
    return () => {
      window.removeEventListener("message", handleMessage);
    };
  }, []);

  useEffect(() => {
    if (useMockData) return;

    // Fetch live theme from the Gateway in API mode.
    let isCancelled = false;
    getPublicTheme()
      .then((res) => {
        if (!isCancelled && res?.theme?.colors && !res.notModified) {
          setTheme((prev) => {
            if (prev.version === res.theme.version && !isCustomized) {
              return prev;
            }
            applyThemeToDom(res.theme.colors);
            return res.theme;
          });
        }
      })
      .catch(() => {
        // Fallback already active
      });

    return () => {
      isCancelled = true;
    };
  }, [isCustomized]);

  const updateColors = (newColors: Partial<ThemeColors>) => {
    setTheme((prev) => {
      const mergedColors = { ...prev.colors, ...newColors };
      applyThemeToDom(mergedColors);
      return {
        ...prev,
        colors: mergedColors,
      };
    });
    setIsCustomized(true);
  };

  const resetColors = () => {
    setTheme(initialTheme);
    applyThemeToDom(initialTheme.colors);
    setIsCustomized(false);
  };

  return (
    <ThemeContext.Provider
      value={{
        theme,
        colors: theme.colors,
        updateColors,
        resetColors,
        isCustomized,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const context = useContext(ThemeContext);
  if (!context) {
    return {
      theme: DEFAULT_THEME,
      colors: DEFAULT_THEME_COLORS,
      updateColors: applyThemeToDom,
      resetColors: () => applyThemeToDom(DEFAULT_THEME_COLORS),
      isCustomized: false,
    };
  }
  return context;
}
