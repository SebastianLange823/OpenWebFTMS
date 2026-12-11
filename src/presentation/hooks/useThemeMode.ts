"use client";

import { useCallback, useEffect, useSyncExternalStore } from "react";

export type ThemeMode = "system" | "light" | "dark";

const THEME_STORAGE_KEY = "web-ftms:theme-mode";
const themeListeners = new Set<() => void>();

function isThemeMode(value: string | null): value is ThemeMode {
  return value === "system" || value === "light" || value === "dark";
}

function readStoredThemeMode(): ThemeMode {
  if (typeof window === "undefined") {
    return "system";
  }
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (isThemeMode(saved)) {
      return saved;
    }
  } catch {
    // Ignore storage access errors
  }
  return "system";
}

function subscribeThemeMode(listener: () => void): () => void {
  themeListeners.add(listener);
  if (typeof window === "undefined") {
    return () => {
      themeListeners.delete(listener);
    };
  }
  const onStorage = (event: StorageEvent) => {
    if (event.key === THEME_STORAGE_KEY) {
      listener();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    themeListeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

function applyThemeToDom(mode: ThemeMode): void {
  if (typeof document === "undefined" || typeof window === "undefined") {
    return;
  }
  const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
  const shouldBeDark = mode === "dark" || (mode === "system" && prefersDark);
  document.documentElement.classList.toggle("dark", shouldBeDark);
}

export function useThemeMode() {
  const themeMode = useSyncExternalStore<ThemeMode>(
    subscribeThemeMode,
    readStoredThemeMode,
    () => "system",
  );

  useEffect(() => {
    applyThemeToDom(themeMode);
    if (typeof window === "undefined") {
      return;
    }
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const handleSystemChange = () => {
      if (themeMode === "system") {
        applyThemeToDom("system");
      }
    };
    media.addEventListener("change", handleSystemChange);
    return () => {
      media.removeEventListener("change", handleSystemChange);
    };
  }, [themeMode]);

  const setThemeMode = useCallback((next: ThemeMode) => {
    applyThemeToDom(next);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // Ignore storage write errors
    }
    for (const listener of themeListeners) {
      listener();
    }
  }, []);

  return {
    themeMode,
    setThemeMode,
  };
}
