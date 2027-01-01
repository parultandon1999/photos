import { useCallback, useEffect, useMemo, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { PersonIcon, RefreshIcon, SparkleIcon } from "@/components/Icons";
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

  const pct =
    progress && progress.total > 0
      ? Math.min(100, Math.round((progress.scanned / progress.total) * 100))
      : 0;

  return (
    <section aria-label="People">
      <div className="page-header">
        <div className="page-header-left">
          <h1 className="page-title">People</h1>
          <p className="page-subtitle">
            Offline face detection via Windows.Media.FaceAnalysis
            {counts.unscanned > 0 ? ` · ${counts.unscanned.toLocaleString()} unscanned` : ""}
          </p>
        </div>

        <button
          type="button"
          className={cn("st-auto-btn", Boolean(progress) && "st-auto-btn--busy")}
          style={{ width: "auto", padding: "0 16px", height: 36 }}
          disabled={Boolean(progress)}
          onClick={() => {
            scanFacesInLibrary()
              .then(() => showToast("Scanning photos locally for faces…"))
              .catch((err) => showToast(String(err)));
          }}
        >
          <RefreshIcon size={14} />
          <span>
            {progress ? `Scanning ${pct}%…` : "Scan for people"}
          </span>
        </button>
      </div>

      {progress && (
        <div className="pg-scan-card" role="status" aria-live="polite">
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, fontWeight: 500 }}>
            <span>Analyzing photos offline… ({progress.scanned} / {progress.total})</span>
            <span style={{ fontFamily: "var(--font-mono)", color: "var(--text-muted)" }}>
              {progress.foundPeople} found · {pct}%
            </span>
          </div>
          <div className="pg-folder-bar">
            <div className="pg-folder-bar-fill" style={{ width: `${pct}%` }} />
          </div>
        </div>
      )}

      <div className="pg-smart-grid">
        <button
          type="button"
          className={cn("pg-smart-card", tab === "any" && "pg-smart-card--active")}
          onClick={() => setTab("any")}
        >
          <span className="pg-smart-icon">
            <PersonIcon size={18} />
          </span>
          <span className="pg-smart-text">
            <span className="pg-smart-title">All People</span>
            <span className="pg-smart-sub">1 or more faces</span>
          </span>
          <span className="pg-smart-count">{counts.anyPeople}</span>
        </button>

        <button
          type="button"
          className={cn("pg-smart-card", tab === "single" && "pg-smart-card--active")}
          onClick={() => setTab("single")}
        >
          <span className="pg-smart-icon">
            <SparkleIcon size={18} />
          </span>
          <span className="pg-smart-text">
            <span className="pg-smart-title">Portraits</span>
            <span className="pg-smart-sub">Solo shots</span>
          </span>
          <span className="pg-smart-count">{counts.portraits}</span>
        </button>

        <button
          type="button"
          className={cn("pg-smart-card", tab === "group" && "pg-smart-card--active")}
          onClick={() => setTab("group")}
        >
          <span className="pg-smart-icon">
            <PersonIcon size={18} />
          </span>
          <span className="pg-smart-text">
            <span className="pg-smart-title">Group Photos</span>
            <span className="pg-smart-sub">2 or more people</span>
          </span>
          <span className="pg-smart-count">{counts.groups}</span>
        </button>
      </div>

      {items.length === 0 ? (
        <div className="empty-state">
          <div className="empty-state-icon">
            <PersonIcon size={22} />
          </div>
          <h2 className="empty-state-title">No photos with detected faces</h2>
          <p className="empty-state-description">
            Click <strong>Scan for people</strong> to detect faces offline using Windows&apos; built-in FaceDetector. No images leave your computer. (Detects face presence &amp; count; biometric identity naming is not performed.)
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
