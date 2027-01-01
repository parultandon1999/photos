import { useCallback, useMemo } from "react";
import { CloseIcon, FolderIcon, HomeIcon, ImageIcon } from "@/components/Icons";
import { Toolbar } from "@/components/Toolbar";
import { AdaptiveGrid } from "@/features/gallery/AdaptiveGrid";
import { MediaListView } from "@/features/gallery/MediaListView";
import { TimelineScrubber } from "@/features/gallery/TimelineScrubber";
import { BatchActionBar } from "@/components/BatchActionBar";
import { useItemActions } from "@/hooks/useItemActions";
import { useMultiSelect } from "@/hooks/useMultiSelect";
import { useAppStore } from "@/stores/appStore";
import { MediaItem } from "@/types";
import { groupItemsByDate } from "@/utils/formatters";

export function GalleryView() {
  const {
    libraryItems,
    libraryTotal,
    searchQuery,
    setSearchQuery,
    formatFilter,
    setFormatFilter,
    viewMode,
    sortField,
    settings,
    addFolderToLibrary,
    openImageViewer,
    openFromLibraryList,
    toggleFavorite,
    viewerPath,
  } = useAppStore();

  const { openContextMenu, renderOverlays } = useItemActions();
  const { selectedIds, toggleOne, selectAll, clearSelection } = useMultiSelect(libraryItems, !viewerPath);

  const densityGap =
    settings.density === "compact" ? 6 : settings.density === "spacious" ? 14 : 10;

  const grouped = useMemo(() => {
    if (sortField !== "date" || viewMode !== "grid") return null;
    return groupItemsByDate(libraryItems);
  }, [libraryItems, sortField, viewMode]);

  const handleJumpToGroup = useCallback((key: string) => {
    const el = document.querySelector(`[data-date-group="${CSS.escape(key)}"]`);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);

  const siblingPaths = useMemo(() => libraryItems.map((entry) => entry.path), [libraryItems]);

  const handleOpenItem = (item: MediaItem) => {
    openFromLibraryList(item.path, siblingPaths);
  };

  return (
    <section className="gallery-view" aria-label="All Photos">
      <div className="page-header">
        <div className="page-header-left">
          <h1 className="page-title">All Photos</h1>
          <p className="page-subtitle">
            {libraryTotal.toLocaleString()} {libraryTotal === 1 ? "item" : "items"}
            {formatFilter !== "all" ? ` · ${formatFilter.toUpperCase()}` : ""}
          </p>
        </div>
        <Toolbar />
      </div>

      <BatchActionBar
        selectedIds={selectedIds}
        totalCount={libraryItems.length}
        onSelectAll={selectAll}
        onClear={clearSelection}
      />

      {(libraryItems.length > 0 || formatFilter !== "all") && (
        <div className="pg-chip-strip" role="tablist" aria-label="Quick format filters">
          {[
            { id: "all", label: "All Media" },
            { id: "jpeg", label: "JPEG" },
            { id: "png", label: "PNG" },
            { id: "webp", label: "WebP" },
            { id: "heic", label: "HEIC" },
            { id: "raw", label: "RAW" },
            { id: "gif", label: "GIF" },
          ].map((chip) => (
            <button
              key={chip.id}
              type="button"
              role="tab"
              aria-selected={formatFilter === chip.id}
              className={formatFilter === chip.id ? "pg-chip pg-chip--active" : "pg-chip"}
              onClick={() => setFormatFilter(chip.id)}
            >
              {chip.label}
            </button>
          ))}
        </div>
      )}

      {(searchQuery || formatFilter !== "all") && (
        <div className="active-filters-bar" aria-label="Active filters">
          {searchQuery && (
            <span className="active-filter-pill">
              Search: &ldquo;{searchQuery}&rdquo;
              <button type="button" onClick={() => setSearchQuery("")} aria-label="Clear search">
                <CloseIcon size={11} />
              </button>
            </span>
          )}
          {formatFilter !== "all" && (
            <span className="active-filter-pill">
              Format: {formatFilter.toUpperCase()}
              <button type="button" onClick={() => setFormatFilter("all")} aria-label="Clear format filter">
                <CloseIcon size={11} />
              </button>
            </span>
          )}
          <button
            type="button"
            className="scan-cancel-btn"
            onClick={() => {
              setSearchQuery("");
              setFormatFilter("all");
            }}
          >
            Clear all
          </button>
        </div>
      )}

      {libraryItems.length === 0 ? (
        <div className="empty-state">
          <div className="empty-state-icon">
            <HomeIcon size={22} />
          </div>
          <h2 className="empty-state-title">
            {searchQuery || formatFilter !== "all"
              ? "No matching photos"
              : "Build your photo library"}
          </h2>
          <p className="empty-state-description">
            {searchQuery || formatFilter !== "all"
              ? "Try clearing your search or format filter."
              : "Add a folder to index images in place into SQLite with cached thumbnails and date-grouped rows, or open a single image right away."}
          </p>
          {searchQuery || formatFilter !== "all" ? (
            formatFilter !== "all" && (
              <button
                type="button"
                className="outline-btn"
                style={{ marginTop: 18 }}
                onClick={() => setFormatFilter("all")}
              >
                Clear filter
              </button>
            )
          ) : (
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
        <MediaListView
          items={libraryItems}
          onOpenItem={handleOpenItem}
          onContextMenuItem={openContextMenu}
        />
      ) : grouped ? (
        <div className="gallery-sections">
          {grouped.map((group) => (
            <div key={group.key} data-date-group={group.key} className="gallery-date-section">
              <div className="date-group-header">
                <span className="date-group-label">{group.label}</span>
                <span className="date-group-rule" aria-hidden="true" />
              </div>
              <AdaptiveGrid
                items={group.items}
                targetRowHeight={settings.thumbnailSize}
                gap={densityGap}
                onOpenItem={handleOpenItem}
                onToggleFavorite={(item) => void toggleFavorite(item)}
                onContextMenuItem={openContextMenu}
                selectedIds={selectedIds}
                onToggleSelect={toggleOne}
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
            onToggleFavorite={(item) => void toggleFavorite(item)}
            onContextMenuItem={openContextMenu}
            selectedIds={selectedIds}
            onToggleSelect={toggleOne}
          />
        </div>
      )}

      {grouped && grouped.length >= 2 && (
        <TimelineScrubber
          groups={grouped.map((g) => ({ key: g.key, label: g.label }))}
          onJumpToKey={handleJumpToGroup}
        />
      )}
      {renderOverlays(siblingPaths)}
    </section>
  );
}
