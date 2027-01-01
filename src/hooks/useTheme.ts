import { useEffect, useState } from "react";
import { setWindowMica, setWindowTheme } from "@/services/tauriClient";
import { DensityMode, ResolvedTheme, ThemeMode } from "@/types";

function getSystemTheme(): ResolvedTheme {
  if (typeof window === "undefined" || !window.matchMedia) {
    return "light";
  }
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

export function useTheme(themeMode: ThemeMode, density: DensityMode, reducedMotion: boolean) {
  const [resolvedTheme, setResolvedTheme] = useState<ResolvedTheme>(() =>
    themeMode === "system" ? getSystemTheme() : themeMode
  );

  useEffect(() => {
    const apply = (resolved: ResolvedTheme) => {
      setResolvedTheme(resolved);
      document.documentElement.setAttribute("data-theme", resolved);
      void setWindowTheme(resolved === "dark");
    };

    if (themeMode !== "system") {
      apply(themeMode);
      return;
    }

    apply(getSystemTheme());
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const listener = (event: MediaQueryListEvent) => apply(event.matches ? "dark" : "light");
    media.addEventListener("change", listener);
    return () => media.removeEventListener("change", listener);
  }, [themeMode]);

  useEffect(() => {
    document.documentElement.setAttribute("data-density", density);
  }, [density]);

  useEffect(() => {
    document.documentElement.setAttribute("data-motion", reducedMotion ? "reduced" : "normal");
  }, [reducedMotion]);

  useEffect(() => {
    let enabled = false;
    try {
      enabled = localStorage.getItem("photos.mica") === "1";
    } catch {
      enabled = false;
    }
    document.documentElement.setAttribute("data-mica", enabled ? "on" : "off");
    void setWindowMica(enabled);
  }, []);

  return resolvedTheme;
}
