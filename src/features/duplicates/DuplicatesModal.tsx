import { useState } from "react";
import { DuplicateIcon, TrashIcon } from "@/components/Icons";
import { ThumbnailImage } from "@/features/gallery/ThumbnailImage";
import { findDuplicates } from "@/services/tauriClient";
import { useAppStore } from "@/stores/appStore";
import { DuplicateGroup, MediaItem } from "@/types";
import { formatBytes } from "@/utils/formatters";

interface DuplicatesModalProps {
  onClose: () => void;
}

export function DuplicatesModal({ onClose }: DuplicatesModalProps) {
  const { trashItemFile } = useAppStore();
  const [includeSimilar, setIncludeSimilar] = useState(true);
  const [scanning, setScanning] = useState(false);
  const [groups, setGroups] = useState<DuplicateGroup[] | null>(null);
  const [confirmItem, setConfirmItem] = useState<MediaItem | null>(null);

  const runScan = async () => {
    setScanning(true);
    try {
      const results = await findDuplicates(includeSimilar);
      setGroups(results);
    } finally {
      setScanning(false);
    }
  };

  const handleTrash = async (item: MediaItem) => {
    setConfirmItem(null);
    await trashItemFile(item);
    setGroups((prev) =>
      prev
        ? prev
            .map((g) => ({ ...g, items: g.items.filter((i) => i.id !== item.id) }))
            .filter((g) => g.items.length >= 2)
        : null
    );
  };

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !confirmItem) onClose();
      }}
    >
      <div className="modal-card duplicates-modal" role="dialog" aria-label="Duplicate Detection">
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 9 }}>
            <DuplicateIcon size={18} />
            <h2 className="modal-title">Duplicate Detection</h2>
          </div>
          <label style={{ display: "inline-flex", alignItems: "center", gap: 7, fontSize: 12.5, color: "var(--text-secondary)" }}>
            <input
              type="checkbox"
              checked={includeSimilar}
              onChange={(e) => setIncludeSimilar(e.target.checked)}
            />
            Include visually similar (dHash)
          </label>
        </div>

        <p className="modal-desc">
          Detects exact duplicates via SHA-256 hash and optionally similar images via perceptual hashing. Nothing is ever deleted automatically.
        </p>

        <div style={{ display: "flex", gap: 8 }}>
          <button
            type="button"
            className="secondary-btn"
            style={{ marginTop: 0 }}
            onClick={() => void runScan()}
            disabled={scanning}
          >
            {scanning ? "Scanning…" : groups ? "Scan again" : "Start scan"}
          </button>
          <button type="button" className="outline-btn" onClick={onClose}>
            Close
          </button>
        </div>

        {groups !== null && groups.length === 0 && (
          <div className="modal-desc" style={{ padding: "20px 0", textAlign: "center" }}>
            No duplicates found across your indexed library.
          </div>
        )}

        {groups && groups.length > 0 && (
          <div className="duplicates-list">
            {groups.map((group) => (
              <div key={`${group.kind}-${group.signature}`} className="dup-group">
                <div className="dup-group-head">
                  <span style={{ fontWeight: 500, color: "var(--text-primary)" }}>
                    {group.kind === "exact" ? "Exact Duplicate" : "Visually Similar"} ({group.items.length} files)
                  </span>
                  <span className="viewer-badge">{group.signature}</span>
                </div>
                <div className="dup-items">
                  {group.items.map((item) => (
                    <div key={item.id} className="dup-item">
                      <div className="dup-thumb">
                        <ThumbnailImage item={item} />
                      </div>
                      <span className="dup-name" title={item.path}>
                        {item.fileName}
                      </span>
                      <span className="dup-meta">
                        {item.width && item.height ? `${item.width}×${item.height}` : "—"} ·{" "}
                        {formatBytes(item.sizeBytes)}
                      </span>
                      <button
                        type="button"
                        className="outline-btn"
                        style={{ height: 28, fontSize: 11.5 }}
                        onClick={() => setConfirmItem(item)}
                      >
                        <TrashIcon size={13} />
                        <span>Recycle</span>
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}

        {confirmItem && (
          <div className="modal-backdrop">
            <div className="modal-card" role="alertdialog">
              <h2 className="modal-title">Move duplicate to Recycle Bin?</h2>
              <p className="modal-desc">
                <strong>{confirmItem.fileName}</strong> ({formatBytes(confirmItem.sizeBytes)}) will be moved to the Recycle Bin.
              </p>
              <div className="modal-actions">
                <button type="button" className="outline-btn" onClick={() => setConfirmItem(null)}>
                  Cancel
                </button>
                <button
                  type="button"
                  className="danger-btn"
                  onClick={() => void handleTrash(confirmItem)}
                >
                  Move to Recycle Bin
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
