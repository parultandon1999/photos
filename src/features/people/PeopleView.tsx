import { useCallback, useEffect, useMemo, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { PersonIcon, RefreshIcon } from "@/components/Icons";
import { AdaptiveGrid } from "@/features/gallery/AdaptiveGrid";
import { useItemActions } from "@/hooks/useItemActions";
import {
  getPeopleCounts,
  isTauriEnvironment,
  queryLibraryItems,
  scanFacesInLibrary,
} from "@/services/tauriClient";
import { useAppStore } from "@/stores/appStore";
import { FaceScanProgress, MediaItem, PeopleCounts } from "@/types";
import { cn } from "@/utils/cn";

type PeopleTab = "any" | "single" | "group";

export function PeopleView() {
  const { settings, openFromLibraryList, toggleFavorite, showToast } = useAppStore();
  const [counts, setCounts] = useState<PeopleCounts>({
    anyPeople: 0,
    portraits: 0,
    groups: 0,
    unscanned: 0,
  });
  const [tab, setTab] = useState<PeopleTab>("any");
  const [items, setItems] = useState<MediaItem[]>([]);
  const [progress, setProgress] = useState<FaceScanProgress | null>(null);

  const refreshPeople = useCallback(async () => {
    const [c, res] = await Promise.all([
      getPeopleCounts(),
      queryLibraryItems({ peopleFilter: tab, limit: 5000 }),
    ]);
    setCounts(c);
    setItems(res.items);
  }, [tab]);

  useEffect(() => {
    void refreshPeople();
  }, [refreshPeople]);

  useEffect(() => {
    if (!isTauriEnvironment()) return;
    let unlistenProg: (() => void) | undefined;
    let unlistenDone: (() => void) | undefined;

    listen<FaceScanProgress>("library:face-scan-progress", (e) => {
      setProgress(e.payload);
    }).then((fn) => {
      unlistenProg = fn;
    });

    listen<number>("library:face-scan-complete", (e) => {
      setProgress(null);
      showToast(`Face scan complete (${e.payload} photos with people)`);
      void refreshPeople();
    }).then((fn) => {
      unlistenDone = fn;
    });

    return () => {
      unlistenProg?.();
      unlistenDone?.();
    };
  }, [refreshPeople, showToast]);

  const { openContextMenu, renderOverlays } = useItemActions({
    onAfterMutate: () => void refreshPeople(),
  });

  const siblingPaths = useMemo(() => items.map((i) => i.path), [items]);
  const densityGap =
    settings.density === "compact" ? 6 : settings.density === "spacious" ? 14 : 10;

  return (
    <section aria-label="People">
      <div className="page-header">
        <div className="page-header-left">
          <h1 className="page-title">People</h1>
          <p className="page-subtitle">
            Local offline face detection via Windows.Media.FaceAnalysis
            {counts.unscanned > 0 ? ` · ${counts.unscanned} unscanned` : ""}
          </p>
        </div>

        <button
          type="button"
          className="secondary-btn"
          style={{ marginTop: 0 }}
          disabled={Boolean(progress)}
          onClick={() => {
            scanFacesInLibrary()
              .then(() => showToast("Scanning photos locally for faces…"))
              .catch((err) => showToast(String(err)));
          }}
        >
          <RefreshIcon size={14} />
          <span>
            {progress
              ? `Scanning ${progress.scanned}/${progress.total}…`
              : "Scan for people"}
          </span>
        </button>
      </div>

      <div className="smart-strip" style={{ marginBottom: 24 }}>
        <button
          type="button"
          className={cn("smart-card", tab === "any" && "popover-item--active")}
          onClick={() => setTab("any")}
        >
          <span className="smart-card-label">All People</span>
          <span className="smart-card-count">{counts.anyPeople}</span>
        </button>
        <button
          type="button"
          className={cn("smart-card", tab === "single" && "popover-item--active")}
          onClick={() => setTab("single")}
        >
          <span className="smart-card-label">Portraits (1 person)</span>
          <span className="smart-card-count">{counts.portraits}</span>
        </button>
        <button
          type="button"
          className={cn("smart-card", tab === "group" && "popover-item--active")}
          onClick={() => setTab("group")}
        >
          <span className="smart-card-label">Group Photos (2+)</span>
          <span className="smart-card-count">{counts.groups}</span>
        </button>
      </div>

      {items.length === 0 ? (
        <div className="empty-state">
          <div className="empty-state-icon">
            <PersonIcon size={22} />
          </div>
          <h2 className="empty-state-title">No photos with detected faces</h2>
          <p className="empty-state-description">
            Click <strong>Scan for people</strong> to detect faces offline using Windows&apos; built-in FaceDetector. No images leave your computer. (Detects presence &amp; count; biometric identity naming is not performed.)
          </p>
        </div>
      ) : (
        <div className="gallery-sections">
          <AdaptiveGrid
            items={items}
            targetRowHeight={settings.thumbnailSize}
            gap={densityGap}
            onOpenItem={(item) => openFromLibraryList(item.path, siblingPaths)}
            onToggleFavorite={(item) => {
              void toggleFavorite(item).then(() => void refreshPeople());
            }}
            onContextMenuItem={openContextMenu}
          />
        </div>
      )}

      {renderOverlays(siblingPaths)}
    </section>
  );
}
