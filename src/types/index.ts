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
