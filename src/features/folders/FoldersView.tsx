import { useState } from "react";
import { DuplicateIcon, FolderIcon, PlusIcon, RefreshIcon, TrashIcon } from "@/components/Icons";
import { Tooltip } from "@/components/Tooltip";
import { DuplicatesModal } from "@/features/duplicates/DuplicatesModal";
import { useAppStore } from "@/stores/appStore";
import { formatBytes, formatShortDate } from "@/utils/formatters";

export function FoldersView() {
  const {
    folders,
    addFolderToLibrary,
    removeFolder,
    rescanLibraryFolder,
    rescanAll,
    scanProgress,
  } = useAppStore();
  const [dupOpen, setDupOpen] = useState(false);

  return (
    <section aria-label="Folders">
      <div className="page-header">
        <div className="page-header-left">
          <h1 className="page-title">Folders</h1>
          <p className="page-subtitle">
            {folders.length} connected {folders.length === 1 ? "folder" : "folders"}
          </p>
        </div>
        <div className="toolbar">
          {folders.length > 0 && (
            <>
              <Tooltip label="Find duplicates">
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => setDupOpen(true)}
                  aria-label="Find duplicates"
                >
                  <DuplicateIcon size={17} />
                </button>
              </Tooltip>
              <Tooltip label="Rescan all folders">
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => void rescanAll()}
                  disabled={Boolean(scanProgress)}
                  aria-label="Rescan all folders"
                >
                  <RefreshIcon size={17} />
                </button>
              </Tooltip>
            </>
          )}
          <Tooltip label="Add folder to library">
            <button
              type="button"
              className="primary-circle-btn"
              onClick={() => void addFolderToLibrary()}
              aria-label="Add folder to library"
            >
              <PlusIcon size={18} />
            </button>
          </Tooltip>
        </div>
      </div>

      {folders.length === 0 ? (
        <div className="empty-state">
          <div className="empty-state-icon">
            <FolderIcon size={22} />
          </div>
          <h2 className="empty-state-title">No folders connected</h2>
          <p className="empty-state-description">
            Connect local folders to index your photos in place. Original files are never copied or modified unless you explicitly edit them.
          </p>
          <button
            type="button"
            className="secondary-btn"
            onClick={() => void addFolderToLibrary()}
          >
            <PlusIcon size={15} />
            <span>Add folder</span>
          </button>
        </div>
      ) : (
        <div className="folders-list">
          {folders.map((folder) => (
            <div key={folder.id} className="folder-card">
              <div className="folder-card-main">
                <div className="folder-card-icon">
                  <FolderIcon size={19} />
                </div>
                <div className="folder-card-info">
                  <span className="folder-card-name">{folder.label}</span>
                  <span className="folder-card-path" title={folder.path}>
                    {folder.path}
                  </span>
                  <span className="folder-card-meta">
                    {folder.itemCount.toLocaleString()} items · {formatBytes(folder.totalBytes)}
                    {folder.lastScannedAt
                      ? ` · Scanned ${formatShortDate(folder.lastScannedAt)}`
                      : " · Scanning…"}
                  </span>
                </div>
              </div>
              <div className="folder-card-actions">
                <Tooltip label="Rescan folder">
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => void rescanLibraryFolder(folder.id)}
                    disabled={Boolean(scanProgress)}
                    aria-label={`Rescan ${folder.label}`}
                  >
                    <RefreshIcon size={16} />
                  </button>
                </Tooltip>
                <Tooltip label="Remove from library (keeps files on disk)">
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => void removeFolder(folder.id, folder.label)}
                    aria-label={`Remove ${folder.label} from library`}
                  >
                    <TrashIcon size={16} />
                  </button>
                </Tooltip>
              </div>
            </div>
          ))}
        </div>
      )}
      {dupOpen && <DuplicatesModal onClose={() => setDupOpen(false)} />}
    </section>
  );
}
