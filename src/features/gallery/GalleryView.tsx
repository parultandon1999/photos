import { HomeIcon } from "@/components/Icons";
import { EmptyState } from "@/components/EmptyState";
import { Toolbar } from "@/components/Toolbar";
import { useAppStore } from "@/stores/appStore";

export function GalleryView() {
  const { searchQuery, viewMode, sortField, sortDirection } = useAppStore();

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

      <EmptyState
        icon={<HomeIcon size={22} />}
        title={searchQuery ? `No matches for "${searchQuery}"` : "Your library is ready"}
        description={
          searchQuery
            ? "No indexed photos match this query yet. Full local search activates once folders are imported in Phase 3."
            : "The application shell, themes, and custom design system are active. Next phases add universal decoding, SQLite indexing, and adaptive thumbnails."
        }
        badge="Phase 1 — Foundation"
      />
    </section>
  );
}
