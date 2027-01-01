import { PersonIcon } from "@/components/Icons";
import { EmptyState } from "@/components/EmptyState";

export function PeopleView() {
  return (
    <section aria-label="People">
      <div className="page-header">
        <div className="page-header-left">
          <h1 className="page-title">People</h1>
          <p className="page-subtitle">0 groups</p>
        </div>
      </div>
      <EmptyState
        icon={<PersonIcon size={22} />}
        title="People view"
        description="Reserved in the navigation rail to preserve the layout. Local face/people grouping requires a dedicated indexing pipeline."
        badge="Future extension"
      />
    </section>
  );
}
