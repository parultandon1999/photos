import { invoke } from "@tauri-apps/api/core";
import { open, save } from "@tauri-apps/plugin-dialog";
import {
  Album,
  AppInfo,
  AppSettings,
  AutoEnhanceSuggestion,
  BgModelStatus,
  BgRemoveOptions,
  BrushStroke,
  DEFAULT_SETTINGS,
  DuplicateGroup,
  EditRecipe,
  FormatDescriptor,
  HistogramData,
  ImageInspection,
  LibraryFolder,
  LibraryQuery,
  LibraryQueryResult,
  LibraryStats,
  MotionPhotoInfo,
  OcrResult,
  PeopleCounts,
  SmartCollectionCounts,
  WindowsIntegrationStatus,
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
          "jxl",
          "avif",
          "heic",
          "heif",
          "hif",
          "cur",
          "cr2",
          "cr3",
          "nef",
          "nrw",
          "arw",
          "dng",
          "raf",
          "orf",
          "rw2",
          "pef",
          "mp4",
          "m4v",
          "mov",
          "webm",
          "mkv",
          "avi",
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

/* Phase 3 — Library, folders, indexing & thumbnails */
export async function pickFolder(): Promise<string | null> {
  if (!isTauriEnvironment()) return null;
  const selected = await open({
    directory: true,
    multiple: false,
    title: "Add Folder to Library",
  });
  return typeof selected === "string" ? selected : null;
}

export async function addLibraryFolder(path: string): Promise<LibraryFolder> {
  return invoke<LibraryFolder>("add_library_folder", { path });
}

export async function autoIndexImageFolder(imagePath: string): Promise<LibraryFolder | null> {
  if (!isTauriEnvironment()) return null;
  return invoke<LibraryFolder | null>("auto_index_image_folder", { imagePath });
}

export async function listLibraryFolders(): Promise<LibraryFolder[]> {
  if (!isTauriEnvironment()) return [];
  return invoke<LibraryFolder[]>("list_library_folders");
}

export async function removeLibraryFolder(folderId: number): Promise<void> {
  return invoke<void>("remove_library_folder", { folderId });
}

export async function rescanFolder(folderId: number): Promise<void> {
  return invoke<void>("rescan_folder", { folderId });
}

export async function rescanAllFolders(): Promise<void> {
  return invoke<void>("rescan_all_folders");
}

export async function cancelLibraryScan(): Promise<void> {
  return invoke<void>("cancel_library_scan");
}

export async function queryLibraryItems(query: LibraryQuery): Promise<LibraryQueryResult> {
  if (!isTauriEnvironment()) return { items: [], total: 0 };
  return invoke<LibraryQueryResult>("query_library_items", { query });
}

export async function getLibraryStats(): Promise<LibraryStats> {
  if (!isTauriEnvironment()) {
    return { totalItems: 0, totalFolders: 0, totalBytes: 0, favoriteCount: 0, thumbCacheBytes: 0 };
  }
  return invoke<LibraryStats>("get_library_stats");
}

export async function fetchThumbnailBlobUrl(itemId: number, hasAlpha: boolean): Promise<string> {
  const bytes = await invoke<ArrayBuffer>("get_thumbnail", { itemId });
  const blob = new Blob([bytes], { type: hasAlpha ? "image/png" : "image/jpeg" });
  return URL.createObjectURL(blob);
}

export async function clearThumbnailCache(): Promise<number> {
  return invoke<number>("clear_thumbnail_cache");
}

/* Phase 4 — Favorites, Albums, Smart Collections & Safe File Ops */
export async function setItemFavorite(itemId: number, isFavorite: boolean): Promise<boolean> {
  return invoke<boolean>("set_favorite", { itemId, isFavorite });
}

export async function toggleFavoriteByPath(path: string): Promise<boolean | null> {
  if (!isTauriEnvironment()) return null;
  return invoke<boolean | null>("toggle_favorite_by_path", { path });
}

export async function createAlbum(name: string): Promise<Album> {
  return invoke<Album>("create_album", { name });
}

export async function renameAlbum(albumId: number, name: string): Promise<void> {
  return invoke<void>("rename_album", { albumId, name });
}

export async function deleteAlbum(albumId: number): Promise<void> {
  return invoke<void>("delete_album", { albumId });
}

export async function listAlbums(): Promise<Album[]> {
  if (!isTauriEnvironment()) return [];
  return invoke<Album[]>("list_albums");
}

export async function addItemsToAlbum(albumId: number, itemIds: number[]): Promise<number> {
  return invoke<number>("add_items_to_album", { albumId, itemIds });
}

export async function removeItemsFromAlbum(albumId: number, itemIds: number[]): Promise<void> {
  return invoke<void>("remove_items_from_album", { albumId, itemIds });
}

export async function getSmartCollectionCounts(): Promise<SmartCollectionCounts> {
  if (!isTauriEnvironment()) {
    return { recentlyAdded: 0, largeImages: 0, rawImages: 0, screenshots: 0, geotagged: 0 };
  }
  return invoke<SmartCollectionCounts>("get_smart_collection_counts");
}

export async function revealFile(path: string): Promise<void> {
  return invoke<void>("reveal_file", { path });
}

export async function renameMediaFile(itemId: number, newName: string): Promise<string> {
  return invoke<string>("rename_media_file", { itemId, newName });
}

export async function trashMediaFile(itemId: number): Promise<void> {
  return invoke<void>("trash_media_file", { itemId });
}

export async function renameFileByPath(path: string, newName: string): Promise<string> {
  return invoke<string>("rename_file_by_path", { path, newName });
}

export async function trashFileByPath(path: string): Promise<void> {
  return invoke<void>("trash_file_by_path", { path });
}

/* Phase 5 — Non-destructive Editing, Export & Duplicate Detection */
export async function loadEditRecipe(itemId: number): Promise<EditRecipe | null> {
  if (!isTauriEnvironment()) return null;
  return invoke<EditRecipe | null>("load_edit_recipe", { itemId });
}

export async function saveEditRecipe(itemId: number, recipe: EditRecipe): Promise<void> {
  return invoke<void>("save_edit_recipe", { itemId, recipe });
}

export async function resetEditRecipe(itemId: number): Promise<void> {
  return invoke<void>("reset_edit_recipe", { itemId });
}

export async function pickExportPath(defaultName: string, format: string): Promise<string | null> {
  if (!isTauriEnvironment()) return null;
  const result = await save({
    title: "Export Edited Image",
    defaultPath: defaultName,
    filters: [{ name: format.toUpperCase(), extensions: [format] }],
  });
  return typeof result === "string" ? result : null;
}

export async function exportEditedImage(
  sourcePath: string,
  destPath: string,
  orientation: number | null,
  recipe: EditRecipe,
  format: string,
  quality: number
): Promise<string> {
  return invoke<string>("export_edited_image", {
    sourcePath,
    destPath,
    orientation,
    recipe,
    format,
    quality,
  });
}

export async function findDuplicates(includeSimilar: boolean): Promise<DuplicateGroup[]> {
  if (!isTauriEnvironment()) return [];
  return invoke<DuplicateGroup[]>("find_duplicates", { includeSimilar });
}

/* Windows OS Integration */
export async function takeStartupFile(): Promise<string | null> {
  if (!isTauriEnvironment()) return null;
  return invoke<string | null>("take_startup_file");
}

export async function getWindowsIntegrationStatus(): Promise<WindowsIntegrationStatus> {
  if (!isTauriEnvironment()) {
    return { supported: false, registered: false, executablePath: "" };
  }
  return invoke<WindowsIntegrationStatus>("get_windows_integration_status");
}

export async function registerWindowsIntegration(): Promise<WindowsIntegrationStatus> {
  return invoke<WindowsIntegrationStatus>("register_windows_integration");
}

export async function unregisterWindowsIntegration(): Promise<WindowsIntegrationStatus> {
  return invoke<WindowsIntegrationStatus>("unregister_windows_integration");
}

export async function openWindowsDefaultApps(): Promise<void> {
  return invoke<void>("open_windows_default_apps");
}

export async function copyImageToClipboard(path: string): Promise<void> {
  return invoke<void>("copy_image_to_clipboard", { path });
}

export async function setAsWallpaper(path: string): Promise<void> {
  return invoke<void>("set_as_wallpaper", { path });
}

export async function printImage(path: string): Promise<void> {
  return invoke<void>("print_image", { path });
}

/* Items 5–10 — Animated Media, OCR, Offline Face Detection & Batch Operations */
export async function readAnimatedMediaBlobUrl(path: string, mimeType: string): Promise<string> {
  const bytes = await invoke<ArrayBuffer>("read_raw_media_bytes", { path });
  const blob = new Blob([bytes], { type: mimeType });
  return URL.createObjectURL(blob);
}

export async function extractOcrText(path: string): Promise<OcrResult> {
  return invoke<OcrResult>("extract_ocr_text", { path });
}

export async function getPeopleCounts(): Promise<PeopleCounts> {
  if (!isTauriEnvironment()) {
    return { anyPeople: 0, portraits: 0, groups: 0, unscanned: 0 };
  }
  return invoke<PeopleCounts>("get_people_counts");
}

export async function scanFacesInLibrary(): Promise<void> {
  return invoke<void>("scan_faces_in_library");
}

export async function batchSetFavorite(itemIds: number[], isFavorite: boolean): Promise<void> {
  return invoke<void>("batch_set_favorite", { itemIds, isFavorite });
}

export async function batchTrashFiles(itemIds: number[]): Promise<number> {
  return invoke<number>("batch_trash_files", { itemIds });
}

export async function batchExportCopies(itemIds: number[], destDir: string): Promise<number> {
  return invoke<number>("batch_export_copies", { itemIds, destDir });
}

/* Pro Editing Studio — Auto Enhance, Background Removal, Brush Erase & Privacy Blur */
export async function autoEnhanceImage(
  path: string,
  orientation: number | null
): Promise<AutoEnhanceSuggestion> {
  return invoke<AutoEnhanceSuggestion>("auto_enhance_image", { path, orientation });
}

export async function applyBackgroundRemove(
  path: string,
  orientation: number | null,
  options: BgRemoveOptions
): Promise<string> {
  const bytes = await invoke<ArrayBuffer>("apply_background_remove", {
    path,
    orientation,
    options,
  });
  return URL.createObjectURL(new Blob([bytes], { type: "image/png" }));
}

export async function applyBrushErase(
  path: string,
  orientation: number | null,
  strokes: BrushStroke[]
): Promise<string> {
  const bytes = await invoke<ArrayBuffer>("apply_brush_erase", {
    path,
    orientation,
    strokes,
  });
  return URL.createObjectURL(new Blob([bytes], { type: "image/png" }));
}

export async function applyBrushBlur(
  path: string,
  orientation: number | null,
  strokes: BrushStroke[],
  sigma: number
): Promise<string> {
  const bytes = await invoke<ArrayBuffer>("apply_brush_blur", {
    path,
    orientation,
    strokes,
    sigma,
  });
  return URL.createObjectURL(new Blob([bytes], { type: "image/png" }));
}

export async function hasOptionalOnnxModel(): Promise<boolean> {
  if (!isTauriEnvironment()) return false;
  return invoke<boolean>("has_optional_onnx_model");
}

export async function getBgModelStatus(): Promise<BgModelStatus> {
  if (!isTauriEnvironment()) {
    return { installed: false, modelName: null, modelPath: null, sizeBytes: 0 };
  }
  return invoke<BgModelStatus>("get_bg_model_status");
}

export async function downloadBgModel(fullPrecision = false): Promise<BgModelStatus> {
  return invoke<BgModelStatus>("download_bg_model", { fullPrecision });
}

export async function deleteBgModel(): Promise<BgModelStatus> {
  return invoke<BgModelStatus>("delete_bg_model");
}

export async function importBgModel(sourcePath: string): Promise<BgModelStatus> {
  return invoke<BgModelStatus>("import_bg_model", { sourcePath });
}

export async function pickOnnxModelFile(): Promise<string | null> {
  if (!isTauriEnvironment()) return null;
  const selected = await open({
    multiple: false,
    directory: false,
    title: "Import ONNX Background Removal Model",
    filters: [
      {
        name: "ONNX Model",
        extensions: ["onnx"],
      },
    ],
  });
  return typeof selected === "string" ? selected : null;
}

export async function setWindowTheme(dark: boolean): Promise<void> {
  if (!isTauriEnvironment()) return;
  try {
    await invoke("set_window_theme", { dark });
  } catch {
    // Non-fatal on older Windows builds
  }
}

export async function openInExternalEditor(path: string, editor: "paint" | "choose"): Promise<void> {
  return invoke<void>("open_in_external_editor", { path, editor });
}

export async function saveBinaryFile(destPath: string, bytes: Uint8Array): Promise<string> {
  return invoke<string>("save_binary_file", {
    destPath,
    bytes: Array.from(bytes),
  });
}

export async function detectMotionPhoto(path: string): Promise<MotionPhotoInfo | null> {
  if (!isTauriEnvironment()) return null;
  return invoke<MotionPhotoInfo | null>("detect_motion_photo", { path });
}

export async function readMotionPhotoBlobUrl(path: string): Promise<string> {
  const bytes = await invoke<ArrayBuffer>("read_motion_photo_video", { path });
  return URL.createObjectURL(new Blob([bytes], { type: "video/mp4" }));
}

export async function openPopoutWindow(path: string, dark = false): Promise<void> {
  return invoke<void>("open_popout_window", { path, dark });
}

export async function getLamaModelStatus(): Promise<BgModelStatus> {
  if (!isTauriEnvironment()) {
    return { installed: false, modelName: null, modelPath: null, sizeBytes: 0 };
  }
  return invoke<BgModelStatus>("get_lama_model_status");
}

export async function downloadLamaModel(): Promise<BgModelStatus> {
  return invoke<BgModelStatus>("download_lama_onnx_model");
}

export async function deleteLamaModel(): Promise<BgModelStatus> {
  return invoke<BgModelStatus>("delete_lama_onnx_model");
}

export async function importLamaModel(sourcePath: string): Promise<BgModelStatus> {
  return invoke<BgModelStatus>("import_lama_onnx_model", { sourcePath });
}

export async function hasLamaModel(): Promise<boolean> {
  if (!isTauriEnvironment()) return false;
  return invoke<boolean>("has_lama_onnx_model");
}

export async function setWindowMica(enabled: boolean): Promise<void> {
  if (!isTauriEnvironment()) return;
  try {
    await invoke("set_window_mica", { enabled });
  } catch {
    // Non-fatal on Windows 10
  }
}
