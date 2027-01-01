import { LayersIcon } from "@/components/Icons";
import { EmptyState } from "@/components/EmptyState";
import { Toolbar } from "@/components/Toolbar";

export function AlbumsView() {
  return (
    <section aria-label="Albums">
      <div className="page-header">
        <div className="page-header-left">
          <h1 className="page-title">Albums</h1>
          <p className="page-subtitle">0 albums</p>
        </div>
        <Toolbar />
      </div>
      <EmptyState
        icon={<LayersIcon size={22} />}
        title="No albums yet"
        description="Create custom albums, smart albums, and curated collections backed by SQLite in Phase 4."
        badge="Planned for Phase 4 — Organization"
      />
    </section>
  );
}
