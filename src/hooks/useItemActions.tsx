import { useCallback, useState } from "react";
import { ContextMenu, ContextMenuItem } from "@/components/ContextMenu";
import {
  CopyIcon,
  EditIcon,
  FolderOpenIcon,
  HeartFilledIcon,
  HeartIcon,
  ImageIcon,
  LayersIcon,
  PopoutIcon,
  PrintIcon,
  TrashIcon,
  WallpaperIcon,
} from "@/components/Icons";
import { copyImageToClipboard, openPopoutWindow, printImage, setAsWallpaper } from "@/services/tauriClient";
import { useAppStore } from "@/stores/appStore";
import { MediaItem } from "@/types";

interface MenuState {
  x: number;
  y: number;
  item: MediaItem;
}

type ModalState =
  | { kind: "rename"; item: MediaItem; value: string }
  | { kind: "delete"; item: MediaItem }
  | { kind: "album"; item: MediaItem }
  | null;

interface UseItemActionsOptions {
  albumContextId?: number;
  onAfterMutate?: () => void;
}

export function useItemActions(options: UseItemActionsOptions = {}) {
  const {
    albums,
    toggleFavorite,
    addToAlbum,
    removeFromAlbum,
    createNewAlbum,
    revealItemInExplorer,
    copyItemPath,
    renameItemFile,
    trashItemFile,
    openFromLibraryList,
    showToast,
  } = useAppStore();

  const [menu, setMenu] = useState<MenuState | null>(null);
  const [modal, setModal] = useState<ModalState>(null);
  const [newAlbumName, setNewAlbumName] = useState("");

  const openContextMenu = useCallback((event: React.MouseEvent, item: MediaItem) => {
    setMenu({ x: event.clientX, y: event.clientY, item });
  }, []);

  const buildMenuItems = useCallback(
    (item: MediaItem, siblingPaths: string[]): ContextMenuItem[] => {
      const list: ContextMenuItem[] = [
        {
          id: "open",
          label: "Open in viewer",
          icon: <ImageIcon size={15} />,
          onClick: () => openFromLibraryList(item.path, siblingPaths),
        },
        {
          id: "open-window",
          label: "Open in new window",
          icon: <PopoutIcon size={15} />,
          onClick: () => {
            const isDark = document.documentElement.getAttribute("data-theme") === "dark";
            openPopoutWindow(item.path, isDark).catch((err) => showToast(String(err)));
          },
        },
        {
          id: "fav",
          label: item.isFavorite ? "Remove from favorites" : "Add to favorites",
          icon: item.isFavorite ? <HeartFilledIcon size={15} /> : <HeartIcon size={15} />,
          onClick: () => {
            void toggleFavorite(item).then(() => options.onAfterMutate?.());
          },
        },
        {
          id: "album",
          label: "Add to album…",
          icon: <LayersIcon size={15} />,
          onClick: () => setModal({ kind: "album", item }),
        },
      ];

      if (options.albumContextId !== undefined) {
        const aid = options.albumContextId;
        list.push({
          id: "remove-album",
          label: "Remove from this album",
          icon: <TrashIcon size={15} />,
          onClick: () => {
            void removeFromAlbum(aid, [item.id]).then(() => options.onAfterMutate?.());
          },
        });
      }

      list.push(
        {
          id: "copy-img",
          label: "Copy image",
          icon: <CopyIcon size={15} />,
          dividerBefore: true,
          onClick: () => {
            copyImageToClipboard(item.path)
              .then(() => showToast("Copied image to clipboard"))
              .catch((err) => showToast(String(err)));
          },
        },
        {
          id: "wallpaper",
          label: "Set as desktop wallpaper",
          icon: <WallpaperIcon size={15} />,
          onClick: () => {
            setAsWallpaper(item.path)
              .then(() => showToast("Updated desktop wallpaper"))
              .catch((err) => showToast(String(err)));
          },
        },
        {
          id: "print",
          label: "Print…",
          icon: <PrintIcon size={15} />,
          onClick: () => {
            printImage(item.path).catch((err) => showToast(String(err)));
          },
        },
        {
          id: "rename",
          label: "Rename…",
          icon: <EditIcon size={15} />,
          dividerBefore: true,
          onClick: () => setModal({ kind: "rename", item, value: item.fileName }),
        },
        {
          id: "reveal",
          label: "Reveal in Explorer",
          icon: <FolderOpenIcon size={15} />,
          onClick: () => void revealItemInExplorer(item.path),
        },
        {
          id: "copy-path",
          label: "Copy file path",
          icon: <CopyIcon size={15} />,
          onClick: () => void copyItemPath(item.path),
        },
        {
          id: "delete",
          label: "Move to Recycle Bin",
          icon: <TrashIcon size={15} />,
          danger: true,
          dividerBefore: true,
          onClick: () => {
            void trashItemFile(item).then(() => options.onAfterMutate?.());
          },
        }
      );

      return list;
    },
    [
      copyItemPath,
      openFromLibraryList,
      options,
      removeFromAlbum,
      revealItemInExplorer,
      showToast,
      toggleFavorite,
    ]
  );

  const renderOverlays = (siblingPaths: string[]) => (
    <>
      {menu && (
        <ContextMenu
          x={menu.x}
          y={menu.y}
          items={buildMenuItems(menu.item, siblingPaths)}
          onClose={() => setMenu(null)}
        />
      )}

      {modal?.kind === "rename" && (
        <div
          className="modal-backdrop"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setModal(null);
          }}
        >
          <form
            className="modal-card"
            onSubmit={(e) => {
              e.preventDefault();
              const target = modal.item;
              const nextName = modal.value;
              setModal(null);
              void renameItemFile(target, nextName).then(() => options.onAfterMutate?.());
            }}
          >
            <h2 className="modal-title">Rename file</h2>
            <p className="modal-desc">
              Rename <strong>{modal.item.fileName}</strong> on disk. Existing files will not be overwritten.
            </p>
            <input
              type="text"
              className="modal-input"
              value={modal.value}
              autoFocus
              onChange={(e) => setModal({ ...modal, value: e.target.value })}
              aria-label="New filename"
            />
            <div className="modal-actions">
              <button type="button" className="outline-btn" onClick={() => setModal(null)}>
                Cancel
              </button>
              <button type="submit" className="secondary-btn" style={{ marginTop: 0 }}>
                Rename
              </button>
            </div>
          </form>
        </div>
      )}

      {modal?.kind === "delete" && (
        <div
          className="modal-backdrop"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setModal(null);
          }}
        >
          <div className="modal-card" role="alertdialog" aria-labelledby="delete-modal-title">
            <h2 id="delete-modal-title" className="modal-title">
              Move to Recycle Bin?
            </h2>
            <p className="modal-desc">
              <strong>{modal.item.fileName}</strong> will be moved to the Recycle Bin and removed from your library index.
            </p>
            <div className="modal-actions">
              <button type="button" className="outline-btn" onClick={() => setModal(null)}>
                Cancel
              </button>
              <button
                type="button"
                className="danger-btn"
                onClick={() => {
                  const target = modal.item;
                  setModal(null);
                  void trashItemFile(target).then(() => options.onAfterMutate?.());
                }}
              >
                Move to Recycle Bin
              </button>
            </div>
          </div>
        </div>
      )}

      {modal?.kind === "album" && (
        <div
          className="modal-backdrop"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setModal(null);
          }}
        >
          <div className="modal-card">
            <h2 className="modal-title">Add to album</h2>
            {albums.length > 0 && (
              <div className="modal-album-list">
                {albums.map((album) => (
                  <button
                    key={album.id}
                    type="button"
                    className="context-menu-item"
                    onClick={() => {
                      const targetId = modal.item.id;
                      setModal(null);
                      void addToAlbum(album.id, [targetId]).then(() => options.onAfterMutate?.());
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
                const targetId = modal.item.id;
                setNewAlbumName("");
                setModal(null);
                void createNewAlbum(name).then((created) => {
                  if (created) {
                    void addToAlbum(created.id, [targetId]).then(() => options.onAfterMutate?.());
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
                aria-label="New album name"
              />
              <button type="submit" className="secondary-btn" style={{ marginTop: 0, flexShrink: 0 }}>
                Create
              </button>
            </form>
            <div className="modal-actions">
              <button type="button" className="outline-btn" onClick={() => setModal(null)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );

  return { openContextMenu, renderOverlays };
}
