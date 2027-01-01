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
import {
  AppInfo,
  AppSettings,
  DEFAULT_SETTINGS,
  NavSection,
  ResolvedTheme,
  SortDirection,
  SortField,
  ViewMode,
} from "@/types";
import {
  getAppInfo,
  listSiblingImages,
  loadSettings,
  pickImageFile,
  saveSettings,
} from "@/services/tauriClient";
import { useTheme } from "@/hooks/useTheme";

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
  closeImageViewer: () => void;
  navigateViewer: (delta: -1 | 1) => void;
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
  const toastTimerRef = useRef<number | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const resolvedTheme = useTheme(settings.theme, settings.density, settings.reducedMotion);

  useEffect(() => {
    let active = true;
    Promise.all([loadSettings(), getAppInfo()])
      .then(([loadedSettings, info]) => {
        if (!active) return;
        setSettings(loadedSettings);
        setViewModeState(loadedSettings.defaultViewMode);
        setSortFieldState(loadedSettings.defaultSortField);
        setSortDirectionState(loadedSettings.defaultSortDirection);
        setAppInfo(info);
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

  const showToast = useCallback((message: string) => {
    setToastMessage(message);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
      toastTimerRef.current = null;
    }, 2800);
  }, []);

  const persistSettings = useCallback((next: AppSettings) => {
    saveSettings(next).catch(() => {
      // Keep UI responsive even if persistence fails temporarily
    });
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
          .catch(() => {
            // Keep single image navigable even if parent folder listing is denied
          });
      } catch (err) {
        showToast(err instanceof Error ? err.message : "Could not open image.");
      }
    },
    [showToast]
  );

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
      closeImageViewer,
      navigateViewer,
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
      closeImageViewer,
      navigateViewer,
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
