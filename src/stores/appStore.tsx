import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { listen } from "@tauri-apps/api/event";
import {
  AppInfo,
  AppSettings,
  DEFAULT_SETTINGS,
  LibraryFolder,
  LibraryStats,
  MediaItem,
  NavSection,
  ResolvedTheme,
  ScanComplete,
  ScanProgress,
  SortDirection,
  SortField,
  ViewMode,
} from "@/types";
import {
  addLibraryFolder,
  cancelLibraryScan,
  clearThumbnailCache,
  getAppInfo,
  getLibraryStats,
  isTauriEnvironment,
  listLibraryFolders,
  listSiblingImages,
  loadSettings,
  pickFolder,
  pickImageFile,
  queryLibraryItems,
  removeLibraryFolder,
  rescanAllFolders,
  rescanFolder,
  saveSettings,
} from "@/services/tauriClient";
import { useTheme } from "@/hooks/useTheme";
import { clearMemoryThumbnailCache } from "@/features/gallery/ThumbnailImage";

interface AppContextValue {
  activeSection: NavSection;
  setActiveSection: (section: NavSection) => void;
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  viewMode: ViewMode;
  setViewMode: (mode: ViewMode) => void;
  sortField: SortField;
  setSortField: (field: SortField) => void;
  sortDirection: SortDirection;
  setSortDirection: (direction: SortDirection) => void;
  settings: AppSettings;
  updateSettings: (patch: Partial<AppSettings>) => void;
  resolvedTheme: ResolvedTheme;
  appInfo: AppInfo | null;
  settingsReady: boolean;
  toastMessage: string | null;
  showToast: (message: string) => void;
  searchInputRef: React.RefObject<HTMLInputElement | null>;
  // Phase 2 — Image Viewer
  viewerPath: string | null;
  viewerSiblings: string[];
  openImageViewer: (explicitPath?: string) => Promise<void>;
  openFromLibraryList: (path: string, siblingPaths: string[]) => void;
  closeImageViewer: () => void;
  navigateViewer: (delta: -1 | 1) => void;
  // Phase 3 — Library
  libraryItems: MediaItem[];
  libraryTotal: number;
  folders: LibraryFolder[];
  libraryStats: LibraryStats | null;
  scanProgress: ScanProgress | null;
  refreshLibrary: () => Promise<void>;
  addFolderToLibrary: (explicitPath?: string) => Promise<void>;
  removeFolder: (folderId: number, label: string) => Promise<void>;
  rescanLibraryFolder: (folderId: number) => Promise<void>;
  rescanAll: () => Promise<void>;
  cancelScan: () => Promise<void>;
  clearCache: () => Promise<number>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [activeSection, setActiveSection] = useState<NavSection>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [settingsReady, setSettingsReady] = useState(false);
  const [viewMode, setViewModeState] = useState<ViewMode>(DEFAULT_SETTINGS.defaultViewMode);
  const [sortField, setSortFieldState] = useState<SortField>(DEFAULT_SETTINGS.defaultSortField);
  const [sortDirection, setSortDirectionState] = useState<SortDirection>(
    DEFAULT_SETTINGS.defaultSortDirection
  );
  const [appInfo, setAppInfo] = useState<AppInfo | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [viewerPath, setViewerPath] = useState<string | null>(null);
  const [viewerSiblings, setViewerSiblings] = useState<string[]>([]);

  const [libraryItems, setLibraryItems] = useState<MediaItem[]>([]);
  const [libraryTotal, setLibraryTotal] = useState(0);
  const [folders, setFolders] = useState<LibraryFolder[]>([]);
  const [libraryStats, setLibraryStats] = useState<LibraryStats | null>(null);
  const [scanProgress, setScanProgress] = useState<ScanProgress | null>(null);

  const toastTimerRef = useRef<number | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const resolvedTheme = useTheme(settings.theme, settings.density, settings.reducedMotion);

  const showToast = useCallback((message: string) => {
    setToastMessage(message);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
      toastTimerRef.current = null;
    }, 3000);
  }, []);

  // Load initial settings, app info, folders, and stats
  useEffect(() => {
    let active = true;
    Promise.all([loadSettings(), getAppInfo(), listLibraryFolders(), getLibraryStats()])
      .then(([loadedSettings, info, folderList, stats]) => {
        if (!active) return;
        setSettings(loadedSettings);
        setViewModeState(loadedSettings.defaultViewMode);
        setSortFieldState(loadedSettings.defaultSortField);
        setSortDirectionState(loadedSettings.defaultSortDirection);
        setAppInfo(info);
        setFolders(folderList);
        setLibraryStats(stats);
        setSettingsReady(true);
      })
      .catch(() => {
        if (!active) return;
        setSettingsReady(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const refreshLibrary = useCallback(async () => {
    try {
      const [result, folderList, stats] = await Promise.all([
        queryLibraryItems({
          search: searchQuery || undefined,
          sortField,
          sortDirection,
          limit: 5000,
          offset: 0,
        }),
        listLibraryFolders(),
        getLibraryStats(),
      ]);
      setLibraryItems(result.items);
      setLibraryTotal(result.total);
      setFolders(folderList);
      setLibraryStats(stats);
    } catch {
      // Keep UI responsive
    }
  }, [searchQuery, sortField, sortDirection]);

  // Re-query SQLite whenever search or sorting changes (lightweight debounce for typing)
  useEffect(() => {
    const timer = window.setTimeout(() => {
      void refreshLibrary();
    }, searchQuery ? 120 : 0);
    return () => window.clearTimeout(timer);
  }, [refreshLibrary, searchQuery]);

  // Listen to live background indexing progress & completion events
  useEffect(() => {
    if (!isTauriEnvironment()) return;
    let unlistenProgress: (() => void) | undefined;
    let unlistenComplete: (() => void) | undefined;

    listen<ScanProgress>("library:scan-progress", (event) => {
      setScanProgress(event.payload);
      // Periodically refresh gallery while indexing so new photos appear progressively!
      if (event.payload.indexed > 0 && event.payload.indexed % 40 === 0) {
        void refreshLibrary();
      }
    })
      .then((fn) => {
        unlistenProgress = fn;
      })
      .catch(() => {});

    listen<ScanComplete>("library:scan-complete", (event) => {
      setScanProgress(null);
      void refreshLibrary();
      const { folderLabel, indexed, pruned, cancelled } = event.payload;
      if (cancelled) {
        showToast(`Scan cancelled for ${folderLabel}`);
      } else {
        const parts: string[] = [];
        if (indexed > 0) parts.push(`${indexed} added/updated`);
        if (pruned > 0) parts.push(`${pruned} removed`);
        showToast(
          parts.length > 0
            ? `Indexed ${folderLabel} (${parts.join(", ")})`
            : `${folderLabel} is up to date`
        );
      }
    })
      .then((fn) => {
        unlistenComplete = fn;
      })
      .catch(() => {});

    return () => {
      unlistenProgress?.();
      unlistenComplete?.();
    };
  }, [refreshLibrary, showToast]);

  const persistSettings = useCallback((next: AppSettings) => {
    saveSettings(next).catch(() => {});
  }, []);

  const updateSettings = useCallback(
    (patch: Partial<AppSettings>) => {
      setSettings((prev) => {
        const next = { ...prev, ...patch };
        persistSettings(next);
        return next;
      });
    },
    [persistSettings]
  );

  const setViewMode = useCallback(
    (mode: ViewMode) => {
      setViewModeState(mode);
      updateSettings({ defaultViewMode: mode });
    },
    [updateSettings]
  );

  const setSortField = useCallback(
    (field: SortField) => {
      setSortFieldState(field);
      updateSettings({ defaultSortField: field });
    },
    [updateSettings]
  );

  const setSortDirection = useCallback(
    (direction: SortDirection) => {
      setSortDirectionState(direction);
      updateSettings({ defaultSortDirection: direction });
    },
    [updateSettings]
  );

  const openImageViewer = useCallback(
    async (explicitPath?: string) => {
      try {
        const target = explicitPath ?? (await pickImageFile());
        if (!target) return;
        setViewerPath(target);
        setViewerSiblings([target]);

        listSiblingImages(target)
          .then((list) => {
            if (list.length > 0) {
              setViewerSiblings(list);
            }
          })
          .catch(() => {});
      } catch (err) {
        showToast(err instanceof Error ? err.message : "Could not open image.");
      }
    },
    [showToast]
  );

  const openFromLibraryList = useCallback((path: string, siblingPaths: string[]) => {
    setViewerPath(path);
    setViewerSiblings(siblingPaths.length > 0 ? siblingPaths : [path]);
  }, []);

  const closeImageViewer = useCallback(() => {
    setViewerPath(null);
    setViewerSiblings([]);
  }, []);

  const navigateViewer = useCallback(
    (delta: -1 | 1) => {
      if (!viewerPath || viewerSiblings.length === 0) return;
      const idx = viewerSiblings.indexOf(viewerPath);
      if (idx < 0) return;
      const nextIdx = idx + delta;
      if (nextIdx >= 0 && nextIdx < viewerSiblings.length) {
        setViewerPath(viewerSiblings[nextIdx]);
      }
    },
    [viewerPath, viewerSiblings]
  );

  const addFolderToLibrary = useCallback(
    async (explicitPath?: string) => {
      try {
        const target = explicitPath ?? (await pickFolder());
        if (!target) return;
        const folder = await addLibraryFolder(target);
        showToast(`Scanning ${folder.label}…`);
        await refreshLibrary();
      } catch (err) {
        showToast(err instanceof Error ? err.message : "Failed to add folder.");
      }
    },
    [refreshLibrary, showToast]
  );

  const removeFolder = useCallback(
    async (folderId: number, label: string) => {
      try {
        await removeLibraryFolder(folderId);
        showToast(`Removed ${label} from library`);
        await refreshLibrary();
      } catch (err) {
        showToast(err instanceof Error ? err.message : "Failed to remove folder.");
      }
    },
    [refreshLibrary, showToast]
  );

  const rescanLibraryFolder = useCallback(
    async (folderId: number) => {
      try {
        await rescanFolder(folderId);
        showToast("Rescanning folder…");
      } catch (err) {
        showToast(err instanceof Error ? err.message : "Failed to start rescan.");
      }
    },
    [showToast]
  );

  const rescanAll = useCallback(async () => {
    try {
      await rescanAllFolders();
      showToast("Rescanning all folders…");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to start rescan.");
    }
  }, [showToast]);

  const cancelScan = useCallback(async () => {
    await cancelLibraryScan().catch(() => {});
  }, []);

  const clearCache = useCallback(async () => {
    clearMemoryThumbnailCache();
    const freed = await clearThumbnailCache();
    await refreshLibrary();
    return freed;
  }, [refreshLibrary]);

  const value = useMemo<AppContextValue>(
    () => ({
      activeSection,
      setActiveSection,
      searchQuery,
      setSearchQuery,
      viewMode,
      setViewMode,
      sortField,
      setSortField,
      sortDirection,
      setSortDirection,
      settings,
      updateSettings,
      resolvedTheme,
      appInfo,
      settingsReady,
      toastMessage,
      showToast,
      searchInputRef,
      viewerPath,
      viewerSiblings,
      openImageViewer,
      openFromLibraryList,
      closeImageViewer,
      navigateViewer,
      libraryItems,
      libraryTotal,
      folders,
      libraryStats,
      scanProgress,
      refreshLibrary,
      addFolderToLibrary,
      removeFolder,
      rescanLibraryFolder,
      rescanAll,
      cancelScan,
      clearCache,
    }),
    [
      activeSection,
      searchQuery,
      viewMode,
      setViewMode,
      sortField,
      setSortField,
      sortDirection,
      setSortDirection,
      settings,
      updateSettings,
      resolvedTheme,
      appInfo,
      settingsReady,
      toastMessage,
      showToast,
      viewerPath,
      viewerSiblings,
      openImageViewer,
      openFromLibraryList,
      closeImageViewer,
      navigateViewer,
      libraryItems,
      libraryTotal,
      folders,
      libraryStats,
      scanProgress,
      refreshLibrary,
      addFolderToLibrary,
      removeFolder,
      rescanLibraryFolder,
      rescanAll,
      cancelScan,
      clearCache,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useAppStore() {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error("useAppStore must be used inside AppProvider");
  }
  return ctx;
}
