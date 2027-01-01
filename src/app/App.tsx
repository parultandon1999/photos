import { useCallback } from "react";
import { TitleBar } from "@/components/TitleBar";
import { Sidebar } from "@/components/Sidebar";
import { GalleryView } from "@/features/gallery/GalleryView";
import { FavoritesView } from "@/features/favorites/FavoritesView";
import { AlbumsView } from "@/features/albums/AlbumsView";
import { PeopleView } from "@/features/people/PeopleView";
import { PlacesView } from "@/features/places/PlacesView";
import { FoldersView } from "@/features/folders/FoldersView";
import { SettingsView } from "@/features/settings/SettingsView";
import { useKeyboardShortcuts } from "@/hooks/useKeyboardShortcuts";
import { AppProvider, useAppStore } from "@/stores/appStore";

function WorkspaceRouter() {
  const { activeSection, setSearchQuery, searchInputRef, searchQuery, toastMessage } =
    useAppStore();

  const handleFocusSearch = useCallback(() => {
    searchInputRef.current?.focus();
    searchInputRef.current?.select();
  }, [searchInputRef]);

  const handleEscape = useCallback(() => {
    if (document.activeElement === searchInputRef.current && searchQuery) {
      setSearchQuery("");
    }
    searchInputRef.current?.blur();
  }, [searchInputRef, searchQuery, setSearchQuery]);

  useKeyboardShortcuts({ onFocusSearch: handleFocusSearch, onEscape: handleEscape });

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
