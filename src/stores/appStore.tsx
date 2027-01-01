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
  Album,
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
  SmartCollectionCounts,
  SortDirection,
  SortField,
  ViewMode,
} from "@/types";
import {
  addItemsToAlbum,
  addLibraryFolder,
  autoIndexImageFolder,
  cancelLibraryScan,
  clearThumbnailCache,
  createAlbum,
  deleteAlbum,
  getAppInfo,
  getLibraryStats,
  getSmartCollectionCounts,
  isTauriEnvironment,
  listAlbums,
  listLibraryFolders,
  listSiblingImages,
  loadSettings,
  pickFolder,
  pickImageFile,
  queryLibraryItems,
  removeItemsFromAlbum,
  removeLibraryFolder,
  renameAlbum,
  renameMediaFile,
  rescanAllFolders,
  rescanFolder,
  revealFile,
  saveSettings,
  setItemFavorite,
  trashMediaFile,
} from "@/services/tauriClient";
import { useTheme } from "@/hooks/useTheme";
import { clearMemoryThumbnailCache } from "@/features/gallery/ThumbnailImage";

interface AppContextValue {
  activeSection: NavSection;
  setActiveSection: (section: NavSection) => void;
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  formatFilter: string;
  setFormatFilter: (filter: string) => void;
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
  openImageViewer: (explicitPath?: string, options?: { skipAutoIndex?: boolean }) => Promise<void>;
  openFromLibraryList: (path: string, siblingPaths: string[]) => void;
  closeImageViewer: () => void;
  navigateViewer: (delta: -1 | 1) => void;
  goToViewerIndex: (index: number) => void;
  removeViewerSibling: (path: string) => void;
  replaceViewerSibling: (oldPath: string, newPath: string) => void;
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
  // Phase 4 — Organization
  albums: Album[];
  smartCounts: SmartCollectionCounts;
  toggleFavorite: (item: MediaItem) => Promise<void>;
  createNewAlbum: (name: string) => Promise<Album | null>;
  renameExistingAlbum: (albumId: number, name: string) => Promise<void>;
  deleteExistingAlbum: (albumId: number, name: string) => Promise<void>;
  addToAlbum: (albumId: number, itemIds: number[]) => Promise<void>;
  removeFromAlbum: (albumId: number, itemIds: number[]) => Promise<void>;
  revealItemInExplorer: (path: string) => Promise<void>;
  copyItemPath: (path: string) => Promise<void>;
  renameItemFile: (item: MediaItem, newName: string) => Promise<void>;
  trashItemFile: (item: MediaItem) => Promise<void>;
}

const DEFAULT_SMART_COUNTS: SmartCollectionCounts = {
  recentlyAdded: 0,
  largeImages: 0,
  rawImages: 0,
  screenshots: 0,
  geotagged: 0,
};

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [activeSection, setActiveSection] = useState<NavSection>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [formatFilter, setFormatFilter] = useState("all");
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
  const [albums, setAlbums] = useState<Album[]>([]);
  const [smartCounts, setSmartCounts] = useState<SmartCollectionCounts>(DEFAULT_SMART_COUNTS);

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

  useEffect(() => {
    let active = true;
    Promise.all([
      loadSettings(),
      getAppInfo(),
      listLibraryFolders(),
      getLibraryStats(),
      listAlbums(),
      getSmartCollectionCounts(),
    ])
      .then(([loadedSettings, info, folderList, stats, albumList, counts]) => {
        if (!active) return;
        setSettings(loadedSettings);
        setViewModeState(loadedSettings.defaultViewMode);
        setSortFieldState(loadedSettings.defaultSortField);
        setSortDirectionState(loadedSettings.defaultSortDirection);
        setAppInfo(info);
        setFolders(folderList);
        setLibraryStats(stats);
        setAlbums(albumList);
        setSmartCounts(counts);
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
      const [result, folderList, stats, albumList, counts] = await Promise.all([
        queryLibraryItems({
          search: searchQuery || undefined,
          formatFilter: formatFilter !== "all" ? formatFilter : undefined,
          sortField,
          sortDirection,
          limit: 20000,
          offset: 0,
        }),
        listLibraryFolders(),
        getLibraryStats(),
        listAlbums(),
        getSmartCollectionCounts(),
      ]);
      setLibraryItems(result.items);
      setLibraryTotal(result.total);
      setFolders(folderList);
      setLibraryStats(stats);
      setAlbums(albumList);
      setSmartCounts(counts);
    } catch {
      // Keep UI responsive
    }
  }, [searchQuery, formatFilter, sortField, sortDirection]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void refreshLibrary();
    }, searchQuery ? 120 : 0);
    return () => window.clearTimeout(timer);
  }, [refreshLibrary, searchQuery]);

  useEffect(() => {
    if (!isTauriEnvironment()) return;
    let unlistenProgress: (() => void) | undefined;
    let unlistenComplete: (() => void) | undefined;

    listen<ScanProgress>("library:scan-progress", (event) => {
      setScanProgress(event.payload);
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
    async (explicitPath?: string, options?: { skipAutoIndex?: boolean }) => {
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

        // Automatically index the image's parent folder into the library when browsing inside the Gallery app.
        if (!options?.skipAutoIndex) {
          autoIndexImageFolder(target)
            .then((added) => {
              if (added) {
                void refreshLibrary();
              }
            })
            .catch(() => {});
        }
      } catch (err) {
        showToast(err instanceof Error ? err.message : "Could not open image.");
      }
    },
    [showToast, refreshLibrary]
  );

  const removeViewerSibling = useCallback((deletedPath: string) => {
    setViewerSiblings((prev) => {
      const idx = prev.indexOf(deletedPath);
      const next = prev.filter((p) => p !== deletedPath);
      if (next.length === 0) {
        setViewerPath(null);
      } else {
        const nextIdx = idx < 0 ? 0 : Math.min(idx, next.length - 1);
        setViewerPath(next[nextIdx]);
      }
      return next;
    });
  }, []);

  const replaceViewerSibling = useCallback((oldPath: string, newPath: string) => {
    setViewerSiblings((prev) => prev.map((p) => (p === oldPath ? newPath : p)));
    setViewerPath((prev) => (prev === oldPath ? newPath : prev));
  }, []);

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

  const goToViewerIndex = useCallback(
    (index: number) => {
      if (index >= 0 && index < viewerSiblings.length) {
        setViewerPath(viewerSiblings[index]);
      }
    },
    [viewerSiblings]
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

  /* Phase 4 — Organization actions */
  const toggleFavorite = useCallback(
    async (item: MediaItem) => {
      try {
        const next = !item.isFavorite;
        await setItemFavorite(item.id, next);
        setLibraryItems((prev) =>
          prev.map((entry) => (entry.id === item.id ? { ...entry, isFavorite: next } : entry))
        );
        void getLibraryStats().then(setLibraryStats).catch(() => {});
      } catch (err) {
        showToast(err instanceof Error ? err.message : "Failed to update favorite.");
      }
    },
    [showToast]
  );

  const createNewAlbum = useCallback(
    async (name: string) => {
      try {
        const album = await createAlbum(name);
        showToast(`Created album "${album.name}"`);
        await refreshLibrary();
        return album;
      } catch (err) {
        showToast(err instanceof Error ? err.message : "Could not create album.");
        return null;
      }
    },
    [refreshLibrary, showToast]
  );

  const renameExistingAlbum = useCallback(
    async (albumId: number, name: string) => {
      try {
        await renameAlbum(albumId, name);
        showToast(`Renamed album to "${name.trim()}"`);
        await refreshLibrary();
      } catch (err) {
        showToast(err instanceof Error ? err.message : "Could not rename album.");
      }
    },
    [refreshLibrary, showToast]
  );

  const deleteExistingAlbum = useCallback(
    async (albumId: number, name: string) => {
      try {
        await deleteAlbum(albumId);
        showToast(`Deleted album "${name}"`);
        await refreshLibrary();
      } catch (err) {
        showToast(err instanceof Error ? err.message : "Could not delete album.");
      }
    },
    [refreshLibrary, showToast]
  );

  const addToAlbum = useCallback(
    async (albumId: number, itemIds: number[]) => {
      try {
        const added = await addItemsToAlbum(albumId, itemIds);
        const album = albums.find((a) => a.id === albumId);
        showToast(
          added > 0
            ? `Added to "${album?.name ?? "album"}"`
            : `Already in "${album?.name ?? "album"}"`
        );
        await refreshLibrary();
      } catch (err) {
        showToast(err instanceof Error ? err.message : "Could not add to album.");
      }
    },
    [albums, refreshLibrary, showToast]
  );

  const removeFromAlbum = useCallback(
    async (albumId: number, itemIds: number[]) => {
      try {
        await removeItemsFromAlbum(albumId, itemIds);
        showToast("Removed from album");
        await refreshLibrary();
      } catch (err) {
        showToast(err instanceof Error ? err.message : "Could not remove from album.");
      }
    },
    [refreshLibrary, showToast]
  );

  const revealItemInExplorer = useCallback(
    async (path: string) => {
      try {
        await revealFile(path);
      } catch (err) {
        showToast(err instanceof Error ? err.message : "Could not reveal file.");
      }
    },
    [showToast]
  );

  const copyItemPath = useCallback(
    async (path: string) => {
      try {
        await navigator.clipboard.writeText(path);
        showToast("Copied file path");
      } catch {
        showToast("Could not copy path");
      }
    },
    [showToast]
  );

  const renameItemFile = useCallback(
    async (item: MediaItem, newName: string) => {
      try {
        await renameMediaFile(item.id, newName);
        showToast(`Renamed to ${newName.trim()}`);
        await refreshLibrary();
      } catch (err) {
        showToast(err instanceof Error ? err.message : "Rename failed.");
      }
    },
    [refreshLibrary, showToast]
  );

  const trashItemFile = useCallback(
    async (item: MediaItem) => {
      try {
        await trashMediaFile(item.id);
        showToast(`Moved ${item.fileName} to Recycle Bin`);
        await refreshLibrary();
      } catch (err) {
        showToast(err instanceof Error ? err.message : "Could not delete file.");
      }
    },
    [refreshLibrary, showToast]
  );

  const value = useMemo<AppContextValue>(
    () => ({
      activeSection,
      setActiveSection,
      searchQuery,
      setSearchQuery,
      formatFilter,
      setFormatFilter,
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
      goToViewerIndex,
      removeViewerSibling,
      replaceViewerSibling,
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
      albums,
      smartCounts,
      toggleFavorite,
      createNewAlbum,
      renameExistingAlbum,
      deleteExistingAlbum,
      addToAlbum,
      removeFromAlbum,
      revealItemInExplorer,
      copyItemPath,
      renameItemFile,
      trashItemFile,
    }),
    [
      activeSection,
      searchQuery,
      formatFilter,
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
      goToViewerIndex,
      removeViewerSibling,
      replaceViewerSibling,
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
      albums,
      smartCounts,
      toggleFavorite,
      createNewAlbum,
      renameExistingAlbum,
      deleteExistingAlbum,
      addToAlbum,
      removeFromAlbum,
      revealItemInExplorer,
      copyItemPath,
      renameItemFile,
      trashItemFile,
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
