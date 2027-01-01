import { useMemo } from "react";
import { HeartIcon } from "@/components/Icons";
import { EmptyState } from "@/components/EmptyState";
import { Toolbar } from "@/components/Toolbar";
import { AdaptiveGrid } from "@/features/gallery/AdaptiveGrid";
import { MediaListView } from "@/features/gallery/MediaListView";
import { useItemActions } from "@/hooks/useItemActions";
import { useAppStore } from "@/stores/appStore";
import { MediaItem } from "@/types";
import { groupItemsByDate } from "@/utils/formatters";

export function FavoritesView() {
  const {
    libraryItems,
    viewMode,
    sortField,
    settings,
    openFromLibraryList,
    toggleFavorite,
  } = useAppStore();

  const { openContextMenu, renderOverlays } = useItemActions();

  const favorites = useMemo(
    () => libraryItems.filter((item) => item.isFavorite),
    [libraryItems]
  );

  const densityGap =
    settings.density === "compact" ? 6 : settings.density === "spacious" ? 14 : 10;

  const grouped = useMemo(() => {
    if (sortField !== "date" || viewMode !== "grid") return null;
    return groupItemsByDate(favorites);
  }, [favorites, sortField, viewMode]);

  const siblingPaths = useMemo(() => favorites.map((i) => i.path), [favorites]);

  const handleOpen = (item: MediaItem) => {
    openFromLibraryList(item.path, siblingPaths);
  };

  return (
    <section aria-label="Favorites">
      <div className="page-header">
        <div className="page-header-left">
          <h1 className="page-title">Favorites</h1>
          <p className="page-subtitle">
            {favorites.length.toLocaleString()} {favorites.length === 1 ? "item" : "items"}
          </p>
        </div>
        <Toolbar />
      </div>

      {favorites.length === 0 ? (
        <EmptyState
          icon={<HeartIcon size={22} />}
          title="No favorites yet"
          description="Click the heart icon on any photo tile or inside the viewer (shortcut L) to collect your favorites here."
        />
      ) : viewMode === "list" ? (
        <MediaListView
          items={favorites}
          onOpenItem={handleOpen}
          onContextMenuItem={openContextMenu}
        />
      ) : grouped ? (
        <div className="gallery-sections">
          {grouped.map((group) => (
            <div key={group.key} className="gallery-date-section">
              <div className="date-group-header">
                <span className="date-group-label">{group.label}</span>
                <span className="date-group-rule" aria-hidden="true" />
              </div>
              <AdaptiveGrid
                items={group.items}
                targetRowHeight={settings.thumbnailSize}
                gap={densityGap}
                onOpenItem={handleOpen}
                onToggleFavorite={(item) => void toggleFavorite(item)}
                onContextMenuItem={openContextMenu}
              />
            </div>
          ))}
        </div>
      ) : (
        <div className="gallery-sections">
          <AdaptiveGrid
            items={favorites}
            targetRowHeight={settings.thumbnailSize}
            gap={densityGap}
            onOpenItem={handleOpen}
            onToggleFavorite={(item) => void toggleFavorite(item)}
            onContextMenuItem={openContextMenu}
          />
        </div>
      )}

      {renderOverlays(siblingPaths)}
    </section>
  );
}
