import { HomeIcon, PlusIcon } from "@/components/Icons";
import { Toolbar } from "@/components/Toolbar";
import { useAppStore } from "@/stores/appStore";

export function GalleryView() {
  const { searchQuery, viewMode, sortField, sortDirection, openImageViewer } = useAppStore();

  return (
    <section className="gallery-view" aria-label="All Photos">
      <div className="page-header">
        <div className="page-header-left">
          <h1 className="page-title">All Photos</h1>
          <p className="page-subtitle">
            0 items · {viewMode === "grid" ? "Grid" : "List"} · Sorted by {sortField} ({sortDirection})
          </p>
        </div>
        <Toolbar />
      </div>

      <div className="date-group-header">
        <span className="date-group-label">Today</span>
        <span className="date-group-rule" aria-hidden="true" />
      </div>

      <div className="empty-state">
        <div className="empty-state-icon">
          <HomeIcon size={22} />
        </div>
        <h2 className="empty-state-title">
          {searchQuery ? `No matches for "${searchQuery}"` : "Open or drop an image to view"}
        </h2>
        <p className="empty-state-description">
          {searchQuery
            ? "No indexed photos match this query yet. Full local search activates once folders are imported in Phase 3."
            : "The Image Engine is active with magic-byte format detection, pure-Rust decoders, smooth zoom/pan, EXIF inspection, and RGB histograms. Drag any image onto this window or open one below."}
        </p>
        {!searchQuery && (
          <button
            type="button"
            className="secondary-btn"
            onClick={() => void openImageViewer()}
          >
            <PlusIcon size={15} />
            <span>Open image</span>
          </button>
        )}
        <span className="empty-state-badge">Phase 2 — Image Engine</span>
      </div>
    </section>
  );
}
