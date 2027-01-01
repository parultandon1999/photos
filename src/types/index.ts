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
}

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
};

export type FormatCategory =
  | "standard"
  | "modern"
  | "professional"
  | "raw"
  | "vector"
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
  decodeError: string | null;
}

export interface HistogramData {
  red: number[];
  green: number[];
  blue: number[];
  luminance: number[];
  maxValue: number;
  samplePixels: number;
}
