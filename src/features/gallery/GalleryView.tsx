import { useMemo } from "react";
import { FolderIcon, HomeIcon, ImageIcon } from "@/components/Icons";
import { Toolbar } from "@/components/Toolbar";
import { AdaptiveGrid } from "@/features/gallery/AdaptiveGrid";
import { MediaListView } from "@/features/gallery/MediaListView";
import { useAppStore } from "@/stores/appStore";
import { MediaItem } from "@/types";
import { groupItemsByDate } from "@/utils/formatters";

export function GalleryView() {
  const {
    libraryItems,
    libraryTotal,
    searchQuery,
    viewMode,
    sortField,
    settings,
    addFolderToLibrary,
    openImageViewer,
    openFromLibraryList,
  } = useAppStore();

  const densityGap =
    settings.density === "compact" ? 6 : settings.density === "spacious" ? 14 : 10;

  const grouped = useMemo(() => {
    if (sortField !== "date" || viewMode !== "grid") return null;
    return groupItemsByDate(libraryItems);
  }, [libraryItems, sortField, viewMode]);

  const handleOpenItem = (item: MediaItem) => {
    const paths = libraryItems.map((entry) => entry.path);
    openFromLibraryList(item.path, paths);
  };

  return (
    <section className="gallery-view" aria-label="All Photos">
      <div className="page-header">
        <div className="page-header-left">
          <h1 className="page-title">All Photos</h1>
          <p className="page-subtitle">
            {libraryTotal.toLocaleString()} {libraryTotal === 1 ? "item" : "items"}
          </p>
        </div>
        <Toolbar />
      </div>

      {libraryItems.length === 0 ? (
        <div className="empty-state">
          <div className="empty-state-icon">
            <HomeIcon size={22} />
          </div>
          <h2 className="empty-state-title">
            {searchQuery ? `No matches for "${searchQuery}"` : "Build your photo library"}
          </h2>
          <p className="empty-state-description">
            {searchQuery
              ? "Try a different filename, extension, format, or camera model."
              : "Add a folder to index images in place into SQLite with cached thumbnails and date-grouped rows, or open a single image right away."}
          </p>
          {!searchQuery && (
            <div className="empty-state-actions">
              <button
                type="button"
                className="secondary-btn"
                onClick={() => void addFolderToLibrary()}
              >
                <FolderIcon size={15} />
                <span>Add folder</span>
              </button>
              <button
                type="button"
                className="outline-btn"
                onClick={() => void openImageViewer()}
              >
                <ImageIcon size={15} />
                <span>Open image</span>
              </button>
            </div>
          )}
        </div>
      ) : viewMode === "list" ? (
        <MediaListView items={libraryItems} onOpenItem={handleOpenItem} />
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
                onOpenItem={handleOpenItem}
              />
            </div>
          ))}
        </div>
      ) : (
        <div className="gallery-sections">
          <AdaptiveGrid
            items={libraryItems}
            targetRowHeight={settings.thumbnailSize}
            gap={densityGap}
            onOpenItem={handleOpenItem}
          />
        </div>
      )}
    </section>
  );
}
