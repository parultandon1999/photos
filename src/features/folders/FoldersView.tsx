import { FolderIcon } from "@/components/Icons";
import { EmptyState } from "@/components/EmptyState";
import { Toolbar } from "@/components/Toolbar";

export function FoldersView() {
  return (
    <section aria-label="Folders">
      <div className="page-header">
        <div className="page-header-left">
          <h1 className="page-title">Folders</h1>
          <p className="page-subtitle">0 watched folders</p>
        </div>
        <Toolbar />
      </div>
      <EmptyState
        icon={<FolderIcon size={22} />}
        title="No folders connected"
        description="Add local folders to index images in place without copying originals. Filesystem watching arrives in Phase 3 & 4."
        badge="Planned for Phase 3 — Library"
      />
    </section>
  );
}
