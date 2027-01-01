import { invoke } from "@tauri-apps/api/core";
import { AppInfo, AppSettings, DEFAULT_SETTINGS } from "@/types";

const LOCAL_STORAGE_KEY = "photos.settings.v1";

export function isTauriEnvironment(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export async function getAppInfo(): Promise<AppInfo> {
  if (!isTauriEnvironment()) {
    return {
      name: "Photos",
      version: "0.1.0",
      phase: "Phase 1 — Foundation",
      platform: "web-preview",
      arch: "unknown",
      configPath: "localStorage",
    };
  }
  return invoke<AppInfo>("get_app_info");
}

export async function loadSettings(): Promise<AppSettings> {
  if (!isTauriEnvironment()) {
    try {
      const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
      if (raw) {
        return { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<AppSettings>) };
      }
    } catch {
      // Fallback to defaults if stored value is unreadable
    }
    return DEFAULT_SETTINGS;
  }
  return invoke<AppSettings>("load_settings");
}

export async function saveSettings(settings: AppSettings): Promise<AppSettings> {
  if (!isTauriEnvironment()) {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(settings));
    return settings;
  }
  return invoke<AppSettings>("save_settings", { settings });
}
