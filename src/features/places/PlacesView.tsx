import { useMemo } from "react";
import { PinIcon } from "@/components/Icons";
import { EmptyState } from "@/components/EmptyState";
import { AdaptiveGrid } from "@/features/gallery/AdaptiveGrid";
import { useItemActions } from "@/hooks/useItemActions";
import { useAppStore } from "@/stores/appStore";
import { MediaItem } from "@/types";

export function PlacesView() {
  const { libraryItems, settings, openFromLibraryList, toggleFavorite } = useAppStore();
  const { openContextMenu, renderOverlays } = useItemActions();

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
    return Array.from(groups.entries());
  }, [geotagged]);

  const siblingPaths = useMemo(() => geotagged.map((i) => i.path), [geotagged]);
  const densityGap =
    settings.density === "compact" ? 6 : settings.density === "spacious" ? 14 : 10;

  return (
    <section aria-label="Places">
      <div className="page-header">
        <div className="page-header-left">
          <h1 className="page-title">Places</h1>
          <p className="page-subtitle">
            {geotagged.length.toLocaleString()} geotagged{" "}
            {geotagged.length === 1 ? "photo" : "photos"}
          </p>
        </div>
      </div>

      {geotagged.length === 0 ? (
        <EmptyState
          icon={<PinIcon size={22} />}
          title="No GPS locations found"
          description="Indexed photos containing EXIF GPS latitude and longitude will be grouped here automatically."
        />
      ) : (
        <div className="gallery-sections">
          {groupedByCoords.map(([key, group]) => (
            <div key={key} className="gallery-date-section">
              <div className="date-group-header">
                <span className="date-group-label">{group.label}</span>
                <span className="date-group-rule" aria-hidden="true" />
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
