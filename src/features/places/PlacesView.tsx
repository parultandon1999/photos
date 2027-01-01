import { PinIcon } from "@/components/Icons";
import { EmptyState } from "@/components/EmptyState";

export function PlacesView() {
  return (
    <section aria-label="Places">
      <div className="page-header">
        <div className="page-header-left">
          <h1 className="page-title">Places</h1>
          <p className="page-subtitle">0 locations</p>
        </div>
      </div>
      <EmptyState
        icon={<PinIcon size={22} />}
        title="No GPS locations yet"
        description="Photos containing EXIF GPS metadata will be grouped by location after metadata extraction and library indexing are enabled."
        badge="Planned for Phase 2–4"
      />
    </section>
  );
}
