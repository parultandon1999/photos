import { useEffect, useState } from "react";
import {
  CheckIcon,
  CloseIcon,
  DownloadIcon,
  HeartFilledIcon,
  LayersIcon,
  TrashIcon,
} from "@/components/Icons";
import {
  batchExportCopies,
  batchSetFavorite,
  batchTrashFiles,
  pickFolder,
} from "@/services/tauriClient";
import { useAppStore } from "@/stores/appStore";

interface BatchActionBarProps {
  selectedIds: Set<number>;
  totalCount?: number;
  onSelectAll?: () => void;
  onClear: () => void;
  onAfterMutate?: () => void;
}

export function BatchActionBar({
  selectedIds,
  totalCount = 0,
  onSelectAll,
  onClear,
  onAfterMutate,
}: BatchActionBarProps) {
  const { albums, addToAlbum, createNewAlbum, refreshLibrary, showToast } = useAppStore();
  const [albumOpen, setAlbumOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [newAlbumName, setNewAlbumName] = useState("");

  useEffect(() => {
    setConfirmDelete(false);
  }, [selectedIds.size]);

  if (selectedIds.size === 0) return null;
  const ids = Array.from(selectedIds);

  const handleBulkFavorite = async () => {
    await batchSetFavorite(ids, true);
    showToast(`Added ${ids.length} item${ids.length === 1 ? "" : "s"} to Favorites`);
    await refreshLibrary();
    onAfterMutate?.();
    onClear();
  };

  const handleBulkExport = async () => {
    const dest = await pickFolder();
    if (!dest) return;
    const count = await batchExportCopies(ids, dest);
    showToast(`Exported ${count} file${count === 1 ? "" : "s"}`);
    onClear();
  };

  const handleBulkDelete = async () => {
    setConfirmDelete(false);
    const trashed = await batchTrashFiles(ids);
    showToast(`Moved ${trashed} item${trashed === 1 ? "" : "s"} to Recycle Bin`);
    await refreshLibrary();
    onAfterMutate?.();
    onClear();
  };

  return (
    <>
      <div className="batch-bar" role="toolbar" aria-label="Selection actions">
        <span className="batch-count">{ids.length} selected</span>

        {onSelectAll && totalCount > ids.length && (
          <button type="button" className="batch-btn" onClick={onSelectAll}>
            <CheckIcon size={13} />
            <span>Select all</span>
          </button>
        )}

        <button type="button" className="batch-btn" onClick={() => void handleBulkFavorite()}>
          <HeartFilledIcon size={13} />
          <span>Favorite</span>
        </button>

        <button type="button" className="batch-btn" onClick={() => setAlbumOpen(true)}>
          <LayersIcon size={13} />
          <span>Add to album</span>
        </button>

        <button type="button" className="batch-btn" onClick={() => void handleBulkExport()}>
          <DownloadIcon size={13} />
          <span>Export</span>
        </button>

        {confirmDelete ? (
          <button
            type="button"
            className="batch-btn batch-btn--danger"
            onClick={() => void handleBulkDelete()}
          >
            <TrashIcon size={13} />
            <span>Confirm delete ({ids.length})</span>
          </button>
        ) : (
          <button
            type="button"
            className="batch-btn batch-btn--danger"
            onClick={() => setConfirmDelete(true)}
          >
            <TrashIcon size={13} />
            <span>Delete</span>
          </button>
        )}

        <div className="batch-bar-spacer" />

        <button
          type="button"
          className="icon-btn"
          style={{ width: 28, height: 28, flexShrink: 0 }}
          onClick={onClear}
          aria-label="Clear selection"
        >
          <CloseIcon size={13} />
        </button>
      </div>

      {albumOpen && (
        <div
          className="modal-backdrop"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setAlbumOpen(false);
          }}
        >
          <div className="modal-card">
            <h2 className="modal-title">Add {ids.length} items to album</h2>
            {albums.length > 0 && (
              <div className="modal-album-list">
                {albums.map((album) => (
                  <button
                    key={album.id}
                    type="button"
                    className="context-menu-item"
                    onClick={() => {
                      setAlbumOpen(false);
                      void addToAlbum(album.id, ids).then(() => {
                        onAfterMutate?.();
                        onClear();
                      });
                    }}
                  >
                    <LayersIcon size={15} />
                    <span style={{ flex: 1 }}>{album.name}</span>
                    <span className="album-card-count">{album.itemCount}</span>
                  </button>
                ))}
              </div>
            )}
            <form
              style={{ display: "flex", gap: 8 }}
              onSubmit={(e) => {
                e.preventDefault();
                const name = newAlbumName.trim();
                if (!name) return;
                setNewAlbumName("");
                setAlbumOpen(false);
                void createNewAlbum(name).then((created) => {
                  if (created) {
                    void addToAlbum(created.id, ids).then(() => {
                      onAfterMutate?.();
                      onClear();
                    });
                  }
                });
              }}
            >
              <input
                type="text"
                className="modal-input"
                placeholder="New album name…"
                value={newAlbumName}
                onChange={(e) => setNewAlbumName(e.target.value)}
              />
              <button type="submit" className="secondary-btn" style={{ marginTop: 0 }}>
                Create
              </button>
            </form>
            <div className="modal-actions">
              <button type="button" className="outline-btn" onClick={() => setAlbumOpen(false)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
