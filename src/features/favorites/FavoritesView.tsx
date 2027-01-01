import { HeartIcon } from "@/components/Icons";
import { EmptyState } from "@/components/EmptyState";
import { Toolbar } from "@/components/Toolbar";

export function FavoritesView() {
  return (
    <section aria-label="Favorites">
      <div className="page-header">
        <div className="page-header-left">
          <h1 className="page-title">Favorites</h1>
          <p className="page-subtitle">0 items</p>
        </div>
        <Toolbar />
      </div>
      <EmptyState
        icon={<HeartIcon size={22} />}
        title="No favorites yet"
        description="Images you mark as favorites will appear here once library indexing and organization are added."
        badge="Planned for Phase 4 — Organization"
      />
    </section>
  );
}
