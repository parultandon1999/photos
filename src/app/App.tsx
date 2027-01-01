import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { TitleBar } from "@/components/TitleBar";
import { Sidebar } from "@/components/Sidebar";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { CommandPalette } from "@/components/CommandPalette";
import { LaunchSplash } from "@/components/LaunchSplash";
import { GalleryView } from "@/features/gallery/GalleryView";
import { FavoritesView } from "@/features/favorites/FavoritesView";
import { AlbumsView } from "@/features/albums/AlbumsView";
import { PeopleView } from "@/features/people/PeopleView";
import { PlacesView } from "@/features/places/PlacesView";
import { FoldersView } from "@/features/folders/FoldersView";
import { SettingsView } from "@/features/settings/SettingsView";
import { ImageViewer } from "@/features/viewer/ImageViewer";
import { useKeyboardShortcuts } from "@/hooks/useKeyboardShortcuts";
import { isTauriEnvironment, takeStartupFile } from "@/services/tauriClient";
import { AppProvider, useAppStore } from "@/stores/appStore";

function WorkspaceRouter() {
  const {
    activeSection,
    setSearchQuery,
    searchInputRef,
    searchQuery,
    toastMessage,
    viewerPath,
    openImageViewer,
    scanProgress,
    cancelScan,
    settingsReady,
  } = useAppStore();

  const [isDragOver, setIsDragOver] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const popoutPath = useMemo<string | null>(() => {
    if (typeof window === "undefined") return null;
    const injected = (window as { __PHOTOS_POPOUT_PATH__?: string }).__PHOTOS_POPOUT_PATH__;
    if (typeof injected === "string" && injected.length > 0) return injected;
    return new URLSearchParams(window.location.search).get("popout");
  }, []);
  const isPopout = Boolean(popoutPath);
  const [sidebarExpanded, setSidebarExpanded] = useState<boolean>(() => {
    try {
      return localStorage.getItem("photos.sidebarExpanded") === "1";
    } catch {
      return false;
    }
  });

  const handleToggleSidebar = useCallback(() => {
    setSidebarExpanded((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("photos.sidebarExpanded", next ? "1" : "0");
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  // Global Ctrl+K Command Palette shortcut
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setCommandOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const handleFocusSearch = useCallback(() => {
    if (viewerPath) return;
    searchInputRef.current?.focus();
    searchInputRef.current?.select();
  }, [searchInputRef, viewerPath]);

  const handleEscape = useCallback(() => {
    if (viewerPath) return;
    if (document.activeElement === searchInputRef.current && searchQuery) {
      setSearchQuery("");
    }
    searchInputRef.current?.blur();
  }, [searchInputRef, searchQuery, setSearchQuery, viewerPath]);

  useKeyboardShortcuts({ onFocusSearch: handleFocusSearch, onEscape: handleEscape });

  const popoutOpenedRef = useRef(false);

  // Reveal the native window only after React has painted the first clean frame (zero flash/glitch).
  useEffect(() => {
    if (!isTauriEnvironment()) return;
    let raf1 = 0;
    let raf2 = 0;
    raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        const win = getCurrentWindow();
        void win.show().then(() => win.setFocus()).catch(() => {});
      });
    });
    return () => {
      window.cancelAnimationFrame(raf1);
      window.cancelAnimationFrame(raf2);
    };
  }, []);

  // Open pop-out photo injected via initialization_script (or ?popout= query fallback)
  useEffect(() => {
    if (!popoutPath) return;
    void openImageViewer(popoutPath);
  }, [popoutPath, openImageViewer]);

  // If the user closes the viewer inside a pop-out window, close the OS window cleanly.
  useEffect(() => {
    if (!isPopout) return;
    if (viewerPath) {
      popoutOpenedRef.current = true;
      return;
    }
    if (popoutOpenedRef.current && isTauriEnvironment()) {
      void getCurrentWindow().close();
    }
  }, [isPopout, viewerPath]);

  // Open file passed via Windows CLI / "Open in Photos" / Default App launch
  useEffect(() => {
    if (!isTauriEnvironment() || isPopout) return;
    let unlistenOpen: (() => void) | undefined;

    takeStartupFile()
      .then((filePath) => {
        if (filePath) {
          void openImageViewer(filePath);
        }
      })
      .catch(() => {});

    listen<string>("app:open-file", (event) => {
      if (event.payload) {
        void openImageViewer(event.payload);
      }
    })
      .then((fn) => {
        unlistenOpen = fn;
      })
      .catch(() => {});

    return () => {
      unlistenOpen?.();
    };
  }, [openImageViewer]);

  useEffect(() => {
    if (!isTauriEnvironment()) return;
    let unlisten: (() => void) | undefined;

    getCurrentWebview()
      .onDragDropEvent((event) => {
        if (event.payload.type === "over" || event.payload.type === "enter") {
          setIsDragOver(true);
        } else if (event.payload.type === "leave") {
          setIsDragOver(false);
        } else if (event.payload.type === "drop") {
          setIsDragOver(false);
          const first = event.payload.paths[0];
          if (first) {
            void openImageViewer(first);
          }
        }
      })
      .then((fn) => {
        unlisten = fn;
      })
      .catch(() => {});

    return () => {
      unlisten?.();
    };
  }, [openImageViewer]);

  const renderView = () => {
    switch (activeSection) {
      case "all":
        return <GalleryView />;
      case "favorites":
        return <FavoritesView />;
      case "albums":
        return <AlbumsView />;
      case "people":
        return <PeopleView />;
      case "places":
        return <PlacesView />;
      case "folders":
        return <FoldersView />;
      case "settings":
        return <SettingsView />;
    }
  };

  const scanPct =
    scanProgress && scanProgress.totalDiscovered > 0
      ? Math.min(100, Math.round((scanProgress.scanned / scanProgress.totalDiscovered) * 100))
      : 0;

  if (isPopout) {
    const popFileName = popoutPath ? popoutPath.split(/[/\\]/).pop() ?? "Photos" : "Photos";
    return (
      <div className="app-shell app-shell--popout">
        <TitleBar title={`${popFileName} — Photos`} />
        <main className="workspace" style={{ margin: 0, borderRadius: 0, border: "none" }}>
          <ErrorBoundary>
            <ImageViewer isPopout />
          </ErrorBoundary>
        </main>
        {toastMessage && (
          <div className="toast" role="status" aria-live="polite">
            {toastMessage}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className={sidebarExpanded ? "app-shell app-shell--sidebar-expanded" : "app-shell"}>
      <LaunchSplash ready={settingsReady} />
      <TitleBar />
      <Sidebar
        expanded={sidebarExpanded}
        onToggleExpand={handleToggleSidebar}
        onOpenCommand={() => setCommandOpen(true)}
      />
      <main className="workspace">
        <ErrorBoundary>{renderView()}</ErrorBoundary>
      </main>
      <ErrorBoundary>
        <ImageViewer />
      </ErrorBoundary>
      <CommandPalette open={commandOpen} onClose={() => setCommandOpen(false)} />
      {isDragOver && (
        <div className="drop-overlay" aria-hidden="true">
          <div className="drop-overlay-card">Drop image to open in Photos</div>
        </div>
      )}
      {scanProgress && (
        <div className="scan-banner" role="status" aria-live="polite">
          <div className="scan-banner-top">
            <span className="scan-banner-title">Indexing {scanProgress.folderLabel}</span>
            <button type="button" className="scan-cancel-btn" onClick={() => void cancelScan()}>
              Cancel
            </button>
          </div>
          <div className="scan-progress-track">
            <div className="scan-progress-fill" style={{ width: `${scanPct}%` }} />
          </div>
          <span className="scan-banner-meta">
            {scanProgress.scanned.toLocaleString()} / {scanProgress.totalDiscovered.toLocaleString()}{" "}
            ({scanProgress.indexed} updated)
          </span>
        </div>
      )}
      {toastMessage && (
        <div className="toast" role="status" aria-live="polite">
          {toastMessage}
        </div>
      )}
    </div>
  );
}

export function App() {
  return (
    <AppProvider>
      <WorkspaceRouter />
    </AppProvider>
  );
}
