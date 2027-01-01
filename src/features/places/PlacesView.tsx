import { useMemo, useState } from "react";
import { CopyIcon, PinIcon } from "@/components/Icons";
import { EmptyState } from "@/components/EmptyState";
import { AdaptiveGrid } from "@/features/gallery/AdaptiveGrid";
import { useItemActions } from "@/hooks/useItemActions";
import { useAppStore } from "@/stores/appStore";
import { MediaItem } from "@/types";
import { cn } from "@/utils/cn";

export function PlacesView() {
  const { libraryItems, settings, openFromLibraryList, toggleFavorite, showToast } = useAppStore();
  const { openContextMenu, renderOverlays } = useItemActions();
  const [selectedCluster, setSelectedCluster] = useState<string>("all");

  const geotagged = useMemo(
    () => libraryItems.filter((item) => item.gpsLat !== null && item.gpsLon !== null),
    [libraryItems]
  );

  const groupedByCoords = useMemo(() => {
    const groups = new Map<string, { label: string; items: MediaItem[] }>();
    for (const item of geotagged) {
      const lat = item.gpsLat!.toFixed(2);
      const lon = item.gpsLon!.toFixed(2);
      const key = `${lat},${lon}`;
      let g = groups.get(key);
      if (!g) {
        g = { label: `${lat}°, ${lon}°`, items: [] };
        groups.set(key, g);
      }
      g.items.push(item);
    }
    return Array.from(groups.entries()).sort((a, b) => b[1].items.length - a[1].items.length);
  }, [geotagged]);

  const visibleGroups =
    selectedCluster === "all"
      ? groupedByCoords
      : groupedByCoords.filter(([key]) => key === selectedCluster);

  const siblingPaths = useMemo(
    () => visibleGroups.flatMap(([, g]) => g.items.map((i) => i.path)),
    [visibleGroups]
  );

  const densityGap =
    settings.density === "compact" ? 6 : settings.density === "spacious" ? 14 : 10;

  return (
    <section aria-label="Places">
      <div className="page-header">
        <div className="page-header-left">
          <h1 className="page-title">Places</h1>
          <p className="page-subtitle">
            {groupedByCoords.length} {groupedByCoords.length === 1 ? "location" : "locations"} ·{" "}
            {geotagged.length.toLocaleString()} geotagged{" "}
            {geotagged.length === 1 ? "photo" : "photos"}
          </p>
        </div>
      </div>

      {groupedByCoords.length > 0 && (
        <>
          <div className="pg-summary-bar">
            <div className="pg-stat-card">
              <span className="pg-stat-label">
                <PinIcon size={12} />
                <span>Locations</span>
              </span>
              <span className="pg-stat-val">{groupedByCoords.length}</span>
            </div>
            <div className="pg-stat-card">
              <span className="pg-stat-label">Geotagged Photos</span>
              <span className="pg-stat-val">{geotagged.length.toLocaleString()}</span>
            </div>
          </div>

          <div className="pg-chip-strip" role="tablist" aria-label="Location filter">
            <button
              type="button"
              role="tab"
              aria-selected={selectedCluster === "all"}
              className={cn("pg-chip", selectedCluster === "all" && "pg-chip--active")}
              onClick={() => setSelectedCluster("all")}
            >
              <span>All Locations</span>
              <span className="pg-chip-count">{geotagged.length}</span>
            </button>
            {groupedByCoords.map(([key, group]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={selectedCluster === key}
                className={cn("pg-chip", selectedCluster === key && "pg-chip--active")}
                onClick={() => setSelectedCluster(key)}
              >
                <PinIcon size={11} />
                <span>{group.label}</span>
                <span className="pg-chip-count">{group.items.length}</span>
              </button>
            ))}
          </div>
        </>
      )}

      {geotagged.length === 0 ? (
        <EmptyState
          icon={<PinIcon size={22} />}
          title="No GPS locations found"
          description="Indexed photos containing EXIF GPS latitude and longitude will be clustered here automatically."
        />
      ) : (
        <div className="gallery-sections">
          {visibleGroups.map(([key, group]) => (
            <div key={key} className="gallery-date-section">
              <div className="date-group-header">
                <span className="date-group-label">{group.label}</span>
                <span className="date-group-rule" aria-hidden="true" />
                <button
                  type="button"
                  className="scan-cancel-btn"
                  style={{ display: "inline-flex", alignItems: "center", gap: 4 }}
                  onClick={() => {
                    navigator.clipboard
                      .writeText(key)
                      .then(() => showToast(`Copied coordinates ${key}`))
                      .catch(() => {});
                  }}
                >
                  <CopyIcon size={11} />
                  <span>Copy</span>
                </button>
              </div>
              <AdaptiveGrid
                items={group.items}
                targetRowHeight={settings.thumbnailSize}
                gap={densityGap}
                onOpenItem={(item) => openFromLibraryList(item.path, siblingPaths)}
                onToggleFavorite={(item) => void toggleFavorite(item)}
                onContextMenuItem={openContextMenu}
              />
            </div>
          ))}
        </div>
      )}

      {renderOverlays(siblingPaths)}
    </section>
  );
}
