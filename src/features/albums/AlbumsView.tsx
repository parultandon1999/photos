import { ReactNode, useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeftIcon,
  CropIcon,
  EditIcon,
  HistoryIcon,
  ImageIcon,
  LayersIcon,
  PlusIcon,
  SparkleIcon,
  TrashIcon,
} from "@/components/Icons";
import { Tooltip } from "@/components/Tooltip";
import { AdaptiveGrid } from "@/features/gallery/AdaptiveGrid";
import { ThumbnailImage } from "@/features/gallery/ThumbnailImage";
import { useItemActions } from "@/hooks/useItemActions";
import { queryLibraryItems } from "@/services/tauriClient";
import { useAppStore } from "@/stores/appStore";
import { Album, MediaItem, SmartCollectionId } from "@/types";
import { formatShortDate } from "@/utils/formatters";

type ActiveCollection =
  | { kind: "album"; album: Album }
  | { kind: "smart"; id: SmartCollectionId; label: string }
  | null;

const SMART_DEFS: Array<{
  id: SmartCollectionId;
  label: string;
  sub: string;
  icon: ReactNode;
}> = [
  { id: "recent", label: "Recently Added", sub: "Newest imports", icon: <HistoryIcon size={18} /> },
  { id: "large", label: "Large Images", sub: "8MP and above", icon: <SparkleIcon size={18} /> },
  { id: "raw", label: "RAW Negatives", sub: "Camera originals", icon: <ImageIcon size={18} /> },
  { id: "screenshots", label: "Screenshots", sub: "Screen captures", icon: <CropIcon size={18} /> },
];

export function AlbumsView() {
  const {
    albums,
    smartCounts,
    settings,
    sortField,
    sortDirection,
    createNewAlbum,
    renameExistingAlbum,
    deleteExistingAlbum,
    openFromLibraryList,
    toggleFavorite,
  } = useAppStore();

  const [active, setActive] = useState<ActiveCollection>(null);
  const [collectionItems, setCollectionItems] = useState<MediaItem[]>([]);
  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [renameTarget, setRenameTarget] = useState<{ album: Album; value: string } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Album | null>(null);

  const loadCollection = useCallback(async () => {
    if (!active) {
      setCollectionItems([]);
      return;
    }
    const res = await queryLibraryItems({
      albumId: active.kind === "album" ? active.album.id : undefined,
      smartCollection: active.kind === "smart" ? active.id : undefined,
      sortField,
      sortDirection,
      limit: 5000,
    });
    setCollectionItems(res.items);
  }, [active, sortField, sortDirection]);

  useEffect(() => {
    void loadCollection();
  }, [loadCollection]);

  const { openContextMenu, renderOverlays } = useItemActions({
    albumContextId: active?.kind === "album" ? active.album.id : undefined,
    onAfterMutate: () => void loadCollection(),
  });

  const siblingPaths = useMemo(() => collectionItems.map((i) => i.path), [collectionItems]);
  const densityGap =
    settings.density === "compact" ? 6 : settings.density === "spacious" ? 14 : 10;

  const countForSmart = (id: SmartCollectionId): number => {
    switch (id) {
      case "recent":
        return smartCounts.recentlyAdded;
      case "large":
        return smartCounts.largeImages;
      case "raw":
        return smartCounts.rawImages;
      case "screenshots":
        return smartCounts.screenshots;
    }
  };

  if (active) {
    const title = active.kind === "album" ? active.album.name : active.label;
    return (
      <section aria-label={title}>
        <div className="album-detail-bar">
          <div className="album-detail-left">
            <Tooltip label="Back to Albums">
              <button
                type="button"
                className="icon-btn"
                onClick={() => setActive(null)}
                aria-label="Back to Albums"
              >
                <ArrowLeftIcon size={17} />
              </button>
            </Tooltip>
            <div>
              <h1 className="page-title" style={{ fontSize: 24 }}>
                {title}
              </h1>
              <p className="page-subtitle">
                {collectionItems.length.toLocaleString()}{" "}
                {collectionItems.length === 1 ? "item" : "items"}
              </p>
            </div>
          </div>

          {active.kind === "album" && (
            <div style={{ display: "flex", gap: 6 }}>
              <Tooltip label="Rename album">
                <button
                  type="button"
                  className="pg-action-pill"
                  onClick={() => setRenameTarget({ album: active.album, value: active.album.name })}
                  aria-label="Rename album"
                >
                  <EditIcon size={14} />
                  <span>Rename</span>
                </button>
              </Tooltip>
              <Tooltip label="Delete album (keeps photos)">
                <button
                  type="button"
                  className="pg-action-pill"
                  onClick={() => setDeleteTarget(active.album)}
                  aria-label="Delete album"
                >
                  <TrashIcon size={14} />
                  <span>Delete</span>
                </button>
              </Tooltip>
            </div>
          )}
        </div>

        {collectionItems.length === 0 ? (
          <div className="empty-state">
            <div className="empty-state-icon">
              <LayersIcon size={22} />
            </div>
            <h2 className="empty-state-title">No photos in this collection</h2>
            <p className="empty-state-description">
              {active.kind === "album"
                ? "Right-click any photo in All Photos and choose “Add to album…” to add it here."
                : "No indexed photos match this smart collection rule yet."}
            </p>
          </div>
        ) : (
          <div className="gallery-sections">
            <AdaptiveGrid
              items={collectionItems}
              targetRowHeight={settings.thumbnailSize}
              gap={densityGap}
              onOpenItem={(item) => openFromLibraryList(item.path, siblingPaths)}
              onToggleFavorite={(item) => {
                void toggleFavorite(item).then(() => void loadCollection());
              }}
              onContextMenuItem={openContextMenu}
            />
          </div>
        )}

        {renderOverlays(siblingPaths)}

        {renameTarget && (
          <div
            className="modal-backdrop"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setRenameTarget(null);
            }}
          >
            <form
              className="modal-card"
              onSubmit={(e) => {
                e.preventDefault();
                const name = renameTarget.value.trim();
                if (!name) return;
                const id = renameTarget.album.id;
                setRenameTarget(null);
                setActive({ kind: "album", album: { ...renameTarget.album, name } });
                void renameExistingAlbum(id, name);
              }}
            >
              <h2 className="modal-title">Rename album</h2>
              <input
                type="text"
                className="modal-input"
                value={renameTarget.value}
                autoFocus
                onChange={(e) => setRenameTarget({ ...renameTarget, value: e.target.value })}
              />
              <div className="modal-actions">
                <button type="button" className="outline-btn" onClick={() => setRenameTarget(null)}>
                  Cancel
                </button>
                <button type="submit" className="secondary-btn" style={{ marginTop: 0 }}>
                  Save
                </button>
              </div>
            </form>
          </div>
        )}

        {deleteTarget && (
          <div
            className="modal-backdrop"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setDeleteTarget(null);
            }}
          >
            <div className="modal-card" role="alertdialog">
              <h2 className="modal-title">Delete album?</h2>
              <p className="modal-desc">
                Album <strong>{deleteTarget.name}</strong> will be removed. Your original photos will remain untouched.
              </p>
              <div className="modal-actions">
                <button type="button" className="outline-btn" onClick={() => setDeleteTarget(null)}>
                  Cancel
                </button>
                <button
                  type="button"
                  className="danger-btn"
                  onClick={() => {
                    const target = deleteTarget;
                    setDeleteTarget(null);
                    setActive(null);
                    void deleteExistingAlbum(target.id, target.name);
                  }}
                >
                  Delete album
                </button>
              </div>
            </div>
          </div>
        )}
      </section>
    );
  }

  return (
    <section aria-label="Albums">
      <div className="page-header">
        <div className="page-header-left">
          <h1 className="page-title">Albums</h1>
          <p className="page-subtitle">
            {albums.length} custom {albums.length === 1 ? "album" : "albums"} · 4 smart collections
          </p>
        </div>
        <button
          type="button"
          className="st-auto-btn"
          style={{ width: "auto", padding: "0 16px", height: 36 }}
          onClick={() => setCreateOpen(true)}
        >
          <PlusIcon size={15} />
          <span>New album</span>
        </button>
      </div>

      <div className="date-group-header">
        <span className="date-group-label">Smart Collections</span>
        <span className="date-group-rule" aria-hidden="true" />
      </div>

      <div className="pg-smart-grid">
        {SMART_DEFS.map((def) => (
          <button
            key={def.id}
            type="button"
            className="pg-smart-card"
            onClick={() => setActive({ kind: "smart", id: def.id, label: def.label })}
          >
            <span className="pg-smart-icon">{def.icon}</span>
            <span className="pg-smart-text">
              <span className="pg-smart-title">{def.label}</span>
              <span className="pg-smart-sub">{def.sub}</span>
            </span>
            <span className="pg-smart-count">{countForSmart(def.id).toLocaleString()}</span>
          </button>
        ))}
      </div>

      <div className="date-group-header">
        <span className="date-group-label">My Albums</span>
        <span className="date-group-rule" aria-hidden="true" />
      </div>

      {albums.length === 0 ? (
        <div className="empty-state" style={{ minHeight: 240 }}>
          <div className="empty-state-icon">
            <LayersIcon size={22} />
          </div>
          <h2 className="empty-state-title">No custom albums yet</h2>
          <p className="empty-state-description">
            Create an album to curate photos without duplicating files on disk.
          </p>
          <button
            type="button"
            className="st-auto-btn"
            style={{ width: "auto", padding: "0 18px", marginTop: 14 }}
            onClick={() => setCreateOpen(true)}
          >
            <PlusIcon size={15} />
            <span>Create first album</span>
          </button>
        </div>
      ) : (
        <div className="albums-grid">
          {albums.map((album) => {
            const fakeCoverItem: MediaItem | null =
              album.coverItemId !== null
                ? {
                    id: album.coverItemId,
                    folderId: 0,
                    path: "",
                    fileName: album.name,
                    extension: album.coverHasAlpha ? "png" : "jpg",
                    formatId: album.coverHasAlpha ? "png" : "jpeg",
                    formatLabel: album.coverHasAlpha ? "PNG" : "JPEG",
                    mimeType: album.coverHasAlpha ? "image/png" : "image/jpeg",
                    supportStatus: "supported",
                    sizeBytes: 0,
                    width: null,
                    height: null,
                    orientation: null,
                    aspectRatio: null,
                    dateTaken: null,
                    modifiedAt: null,
                    createdAt: null,
                    addedAt: album.createdAt,
                    cameraMake: null,
                    cameraModel: null,
                    isFavorite: false,
                    hasAlpha: album.coverHasAlpha,
                    thumbKey: `album-cover-${album.coverItemId}`,
                    gpsLat: null,
                    gpsLon: null,
                    faceCount: null,
                  }
                : null;

            return (
              <button
                key={album.id}
                type="button"
                className="pg-album-card"
                onClick={() => setActive({ kind: "album", album })}
              >
                <div className="pg-album-cover">
                  {fakeCoverItem ? (
                    <ThumbnailImage item={fakeCoverItem} />
                  ) : (
                    <LayersIcon size={26} />
                  )}
                  <span className="pg-album-count-pill">{album.itemCount}</span>
                </div>
                <div className="pg-album-meta">
                  <span className="pg-album-name">{album.name}</span>
                  <span className="pg-album-sub">Updated {formatShortDate(album.updatedAt)}</span>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {createOpen && (
        <div
          className="modal-backdrop"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setCreateOpen(false);
          }}
        >
          <form
            className="modal-card"
            onSubmit={(e) => {
              e.preventDefault();
              const trimmed = newName.trim();
              if (!trimmed) return;
              setNewName("");
              setCreateOpen(false);
              void createNewAlbum(trimmed);
            }}
          >
            <h2 className="modal-title">New album</h2>
            <p className="modal-desc">Organize photos into a virtual album stored locally in SQLite.</p>
            <input
              type="text"
              className="modal-input"
              placeholder="e.g. Kyoto Autumn"
              value={newName}
              autoFocus
              onChange={(e) => setNewName(e.target.value)}
              aria-label="Album name"
            />
            <div className="modal-actions">
              <button type="button" className="outline-btn" onClick={() => setCreateOpen(false)}>
                Cancel
              </button>
              <button type="submit" className="secondary-btn" style={{ marginTop: 0 }}>
                Create
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}
