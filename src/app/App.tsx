import { useCallback, useEffect, useState } from "react";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { TitleBar } from "@/components/TitleBar";
import { Sidebar } from "@/components/Sidebar";
import { GalleryView } from "@/features/gallery/GalleryView";
import { FavoritesView } from "@/features/favorites/FavoritesView";
import { AlbumsView } from "@/features/albums/AlbumsView";
import { PeopleView } from "@/features/people/PeopleView";
import { PlacesView } from "@/features/places/PlacesView";
import { FoldersView } from "@/features/folders/FoldersView";
import { SettingsView } from "@/features/settings/SettingsView";
import { ImageViewer } from "@/features/viewer/ImageViewer";
import { useKeyboardShortcuts } from "@/hooks/useKeyboardShortcuts";
import { isTauriEnvironment } from "@/services/tauriClient";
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
  } = useAppStore();

  const [isDragOver, setIsDragOver] = useState(false);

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

  // Native Tauri drag-and-drop: dropping any image opens it right away in the viewer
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

  return (
    <div className="app-shell">
      <TitleBar />
      <Sidebar />
      <main className="workspace">{renderView()}</main>
      <ImageViewer />
      {isDragOver && (
        <div className="drop-overlay" aria-hidden="true">
          <div className="drop-overlay-card">Drop image to open in Photos</div>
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
