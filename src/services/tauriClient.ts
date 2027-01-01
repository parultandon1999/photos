import { invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
import {
  AppInfo,
  AppSettings,
  DEFAULT_SETTINGS,
  FormatDescriptor,
  HistogramData,
  ImageInspection,
} from "@/types";

const LOCAL_STORAGE_KEY = "photos.settings.v1";

export function isTauriEnvironment(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export async function getAppInfo(): Promise<AppInfo> {
  if (!isTauriEnvironment()) {
    return {
      name: "Photos",
      version: "0.1.0",
      phase: "Phase 2 — Image Engine",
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

export async function getSupportedFormats(): Promise<FormatDescriptor[]> {
  if (!isTauriEnvironment()) {
    return [];
  }
  return invoke<FormatDescriptor[]>("get_supported_formats");
}

export async function pickImageFile(): Promise<string | null> {
  if (!isTauriEnvironment()) {
    return null;
  }
  const selected = await open({
    multiple: false,
    directory: false,
    title: "Open Image",
    filters: [
      {
        name: "Supported Images",
        extensions: [
          "jpg",
          "jpeg",
          "jpe",
          "png",
          "apng",
          "webp",
          "gif",
          "bmp",
          "dib",
          "tif",
          "tiff",
          "qoi",
          "ico",
          "tga",
          "targa",
          "dds",
          "hdr",
          "exr",
          "pnm",
          "pbm",
          "pgm",
          "ppm",
          "svg",
        ],
      },
      {
        name: "All Files (inspect format)",
        extensions: ["*"],
      },
    ],
  });
  return typeof selected === "string" ? selected : null;
}

export async function inspectImage(path: string): Promise<ImageInspection> {
  return invoke<ImageInspection>("inspect_image", { path });
}

export async function decodeImageToBlobUrl(
  path: string,
  orientation: number | null,
  maxDimension: number | null = 4096
): Promise<string> {
  const bytes = await invoke<ArrayBuffer>("decode_image", {
    path,
    orientation,
    maxDimension,
  });
  const blob = new Blob([bytes], { type: "image/png" });
  return URL.createObjectURL(blob);
}

export async function getImageHistogram(
  path: string,
  orientation: number | null
): Promise<HistogramData> {
  return invoke<HistogramData>("get_image_histogram", { path, orientation });
}

export async function listSiblingImages(path: string): Promise<string[]> {
  return invoke<string[]>("list_sibling_images", { path });
}
