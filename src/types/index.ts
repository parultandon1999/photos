export type NavSection =
  | "all"
  | "favorites"
  | "albums"
  | "people"
  | "places"
  | "folders"
  | "settings";

export type ThemeMode = "light" | "dark" | "system";
export type ResolvedTheme = "light" | "dark";
export type ViewMode = "grid" | "list";
export type DensityMode = "compact" | "comfortable" | "spacious";
export type SortField = "date" | "name" | "size" | "resolution" | "format";
export type SortDirection = "asc" | "desc";

export interface AppSettings {
  theme: ThemeMode;
  density: DensityMode;
  thumbnailSize: number;
  defaultViewMode: ViewMode;
  defaultSortField: SortField;
  defaultSortDirection: SortDirection;
  reducedMotion: boolean;
  slideshowIntervalSec: number;
  shortcuts: Record<string, string>;
}

export const DEFAULT_SHORTCUTS: Record<string, string> = {
  prevImage: "ArrowLeft",
  nextImage: "ArrowRight",
  zoomIn: "=",
  zoomOut: "-",
  fitWindow: "0",
  actualSize: "1",
  rotateRight: "r",
  flipHorizontal: "h",
  flipVertical: "v",
  fullscreen: "f",
  toggleInfo: "i",
  toggleFavorite: "l",
  toggleEditor: "e",
  toggleSlideshow: " ",
};

export interface AppInfo {
  name: string;
  version: string;
  phase: string;
  platform: string;
  arch: string;
  configPath: string;
}

export const DEFAULT_SETTINGS: AppSettings = {
  theme: "light",
  density: "comfortable",
  thumbnailSize: 220,
  defaultViewMode: "grid",
  defaultSortField: "date",
  defaultSortDirection: "desc",
  reducedMotion: false,
  slideshowIntervalSec: 4,
  shortcuts: DEFAULT_SHORTCUTS,
};

export type FormatCategory =
  | "standard"
  | "modern"
  | "professional"
  | "raw"
  | "vector"
  | "video"
  | "unknown";

export type SupportStatus = "supported" | "requires_external_codec" | "unsupported";

export interface FormatDescriptor {
  id: string;
  label: string;
  mimeType: string;
  extensions: string[];
  category: FormatCategory;
  status: SupportStatus;
  note: string;
}

export interface DetectedFormat {
  descriptor: FormatDescriptor;
  detectedBy: string;
  fileExtension: string;
  extensionMismatch: boolean;
}

export interface DecodedImageMeta {
  width: number;
  height: number;
  colorSpace: string;
  bitDepth: number;
  hasAlpha: boolean;
}

export interface FileInfo {
  fileName: string;
  fullPath: string;
  extension: string;
  sizeBytes: number;
  createdAt: string | null;
  modifiedAt: string | null;
}

export interface ExifInfo {
  orientation: number | null;
  dateTaken: string | null;
  cameraMake: string | null;
  cameraModel: string | null;
  lensModel: string | null;
  iso: number | null;
  aperture: string | null;
  shutterSpeed: string | null;
  focalLength: string | null;
  colorSpace: string | null;
  gpsLatitude: number | null;
  gpsLongitude: number | null;
}

export interface ImageInspection {
  file: FileInfo;
  format: DetectedFormat;
  image: DecodedImageMeta | null;
  exif: ExifInfo;
  isVideo: boolean;
  isAnimated: boolean;
  decodeError: string | null;
}

export interface OcrResult {
  text: string;
  lines: string[];
  language: string;
}

export interface PeopleCounts {
  anyPeople: number;
  portraits: number;
  groups: number;
  unscanned: number;
}

export interface FaceScanProgress {
  scanned: number;
  total: number;
  foundPeople: number;
}

export interface HistogramData {
  red: number[];
  green: number[];
  blue: number[];
  luminance: number[];
  maxValue: number;
  samplePixels: number;
}

export interface LibraryFolder {
  id: number;
  path: string;
  label: string;
  addedAt: string;
  lastScannedAt: string | null;
  itemCount: number;
  totalBytes: number;
}

export interface MediaItem {
  id: number;
  folderId: number;
  path: string;
  fileName: string;
  extension: string;
  formatId: string;
  formatLabel: string;
  mimeType: string;
  supportStatus: SupportStatus;
  sizeBytes: number;
  width: number | null;
  height: number | null;
  orientation: number | null;
  aspectRatio: number | null;
  dateTaken: string | null;
  modifiedAt: string | null;
  createdAt: string | null;
  addedAt: string;
  cameraMake: string | null;
  cameraModel: string | null;
  isFavorite: boolean;
  hasAlpha: boolean;
  thumbKey: string | null;
  gpsLat: number | null;
  gpsLon: number | null;
  faceCount: number | null;
}

export type SmartCollectionId = "recent" | "large" | "raw" | "screenshots";

export interface LibraryQuery {
  search?: string;
  folderId?: number | null;
  albumId?: number | null;
  favoritesOnly?: boolean;
  formatFilter?: string | null;
  smartCollection?: SmartCollectionId | null;
  geotaggedOnly?: boolean;
  peopleFilter?: "any" | "single" | "group" | "none" | null;
  sortField?: SortField;
  sortDirection?: SortDirection;
  limit?: number;
  offset?: number;
}

export interface Album {
  id: number;
  name: string;
  coverItemId: number | null;
  coverHasAlpha: boolean;
  itemCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface SmartCollectionCounts {
  recentlyAdded: number;
  largeImages: number;
  rawImages: number;
  screenshots: number;
  geotagged: number;
}

export interface LibraryQueryResult {
  items: MediaItem[];
  total: number;
}

export interface LibraryStats {
  totalItems: number;
  totalFolders: number;
  totalBytes: number;
  favoriteCount: number;
  thumbCacheBytes: number;
}

export interface ScanProgress {
  folderId: number;
  folderLabel: string;
  scanned: number;
  indexed: number;
  skipped: number;
  totalDiscovered: number;
}

export interface ScanComplete {
  folderId: number;
  folderLabel: string;
  indexed: number;
  skipped: number;
  pruned: number;
  cancelled: boolean;
}

export interface EditRecipe {
  exposure: number;
  brightness: number;
  contrast: number;
  saturation: number;
  temperature: number;
  tint: number;
  sharpness: number;
  rotation: number;
  straighten: number;
  flipH: boolean;
  flipV: boolean;
  cropX: number;
  cropY: number;
  cropW: number;
  cropH: number;
  // Pro color & creative adjustments
  highlights: number;
  shadows: number;
  whites: number;
  blacks: number;
  vibrance: number;
  clarity: number;
  vignette: number;
  grain: number;
  fade: number;
  blur: number;
  blackAndWhite: boolean;
}

export const DEFAULT_EDIT_RECIPE: EditRecipe = {
  exposure: 0,
  brightness: 0,
  contrast: 0,
  saturation: 0,
  temperature: 0,
  tint: 0,
  sharpness: 0,
  rotation: 0,
  straighten: 0,
  flipH: false,
  flipV: false,
  cropX: 0,
  cropY: 0,
  cropW: 1,
  cropH: 1,
  highlights: 0,
  shadows: 0,
  whites: 0,
  blacks: 0,
  vibrance: 0,
  clarity: 0,
  vignette: 0,
  grain: 0,
  fade: 0,
  blur: 0,
  blackAndWhite: false,
};

export interface BgRemoveOptions {
  tolerance: number;
  feather: number;
  backgroundMode: "transparent" | "white" | "black" | "warm" | "blur";
  blurRadius: number;
}

export interface BgModelStatus {
  installed: boolean;
  modelName: string | null;
  modelPath: string | null;
  sizeBytes: number;
}

export interface BgModelDownloadProgress {
  downloaded: number;
  total: number;
  percent: number;
}

export interface MotionPhotoInfo {
  kind: "live_paired" | "embedded_mp4";
  videoPath: string | null;
  offset: number | null;
  length: number | null;
}

export interface BrushStroke {
  points: Array<[number, number]>;
  radius: number;
}

export interface AutoEnhanceSuggestion {
  exposure: number;
  brightness: number;
  contrast: number;
  highlights: number;
  shadows: number;
  vibrance: number;
  sharpness: number;
}

export interface DuplicateGroup {
  kind: "exact" | "similar";
  signature: string;
  items: MediaItem[];
}

export interface WindowsIntegrationStatus {
  supported: boolean;
  registered: boolean;
  executablePath: string;
}
