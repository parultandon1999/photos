import { useState } from "react";
import {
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
  onClear: () => void;
  onAfterMutate?: () => void;
}

export function BatchActionBar({ selectedIds, onClear, onAfterMutate }: BatchActionBarProps) {
  const { albums, addToAlbum, createNewAlbum, refreshLibrary, showToast } = useAppStore();
  const [albumOpen, setAlbumOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [newAlbumName, setNewAlbumName] = useState("");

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
    setDeleteOpen(false);
    const trashed = await batchTrashFiles(ids);
    showToast(`Moved ${trashed} item${trashed === 1 ? "" : "s"} to Recycle Bin`);
    await refreshLibrary();
    onAfterMutate?.();
    onClear();
  };

  return (
    <>
      <div className="batch-bar" role="toolbar" aria-label="Batch selection actions">
        <span className="batch-count">{ids.length} selected</span>

        <button type="button" className="batch-btn" onClick={() => void handleBulkFavorite()}>
          <HeartFilledIcon size={13} />
          <span>Favorite</span>
        </button>

        <button type="button" className="batch-btn" onClick={() => setAlbumOpen(true)}>
          <LayersIcon size={13} />
          <span>Album</span>
        </button>

        <button type="button" className="batch-btn" onClick={() => void handleBulkExport()}>
          <DownloadIcon size={13} />
          <span>Export</span>
        </button>

        <button
          type="button"
          className="batch-btn batch-btn--danger"
          onClick={() => setDeleteOpen(true)}
        >
          <TrashIcon size={13} />
          <span>Recycle</span>
        </button>

        <button
          type="button"
          className="icon-btn"
          style={{ width: 28, height: 28 }}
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

      {deleteOpen && (
        <div
          className="modal-backdrop"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setDeleteOpen(false);
          }}
        >
          <div className="modal-card" role="alertdialog">
            <h2 className="modal-title">Move {ids.length} items to Recycle Bin?</h2>
            <p className="modal-desc">
              All selected files will be moved safely to the Windows Recycle Bin and removed from your library index.
            </p>
            <div className="modal-actions">
              <button type="button" className="outline-btn" onClick={() => setDeleteOpen(false)}>
                Cancel
              </button>
              <button type="button" className="danger-btn" onClick={() => void handleBulkDelete()}>
                Move to Recycle Bin
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
