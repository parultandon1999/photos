import { useState } from "react";
import {
  DuplicateIcon,
  FolderIcon,
  FolderOpenIcon,
  PlusIcon,
  RefreshIcon,
  TrashIcon,
} from "@/components/Icons";
import { Tooltip } from "@/components/Tooltip";
import { DuplicatesModal } from "@/features/duplicates/DuplicatesModal";
import { useAppStore } from "@/stores/appStore";
import { formatBytes, formatShortDate } from "@/utils/formatters";

export function FoldersView() {
  const {
    folders,
    libraryStats,
    addFolderToLibrary,
    removeFolder,
    rescanLibraryFolder,
    rescanAll,
    revealItemInExplorer,
    scanProgress,
  } = useAppStore();
  const [dupOpen, setDupOpen] = useState(false);

  const totalBytes = Math.max(1, libraryStats?.totalBytes ?? 0);

  return (
    <section aria-label="Folders">
      <div className="page-header">
        <div className="page-header-left">
          <h1 className="page-title">Folders</h1>
          <p className="page-subtitle">
            {folders.length} watched {folders.length === 1 ? "folder" : "folders"} · Live synced in place
          </p>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          {folders.length > 0 && (
            <>
              <button
                type="button"
                className="pg-action-pill"
                onClick={() => setDupOpen(true)}
              >
                <DuplicateIcon size={14} />
                <span>Duplicates</span>
              </button>
              <button
                type="button"
                className="pg-action-pill"
                onClick={() => void rescanAll()}
                disabled={Boolean(scanProgress)}
              >
                <RefreshIcon size={14} />
                <span>Rescan all</span>
              </button>
            </>
          )}
          <button
            type="button"
            className="st-auto-btn"
            style={{ width: "auto", padding: "0 16px", height: 34 }}
            onClick={() => void addFolderToLibrary()}
          >
            <PlusIcon size={15} />
            <span>Add folder</span>
          </button>
        </div>
      </div>

      {folders.length > 0 && (
        <div className="pg-summary-bar">
          <div className="pg-stat-card">
            <span className="pg-stat-label">Connected Folders</span>
            <span className="pg-stat-val">{folders.length}</span>
          </div>
          <div className="pg-stat-card">
            <span className="pg-stat-label">Total Media</span>
            <span className="pg-stat-val">
              {(libraryStats?.totalItems ?? 0).toLocaleString()}
            </span>
          </div>
          <div className="pg-stat-card">
            <span className="pg-stat-label">Library Disk Size</span>
            <span className="pg-stat-val">{formatBytes(libraryStats?.totalBytes ?? 0)}</span>
          </div>
          <div className="pg-stat-card">
            <span className="pg-stat-label">
              <span className="pg-live-dot" />
              <span>File Watcher</span>
            </span>
            <span className="pg-stat-val" style={{ fontSize: 15 }}>Active</span>
          </div>
        </div>
      )}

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
            className="st-auto-btn"
            style={{ width: "auto", padding: "0 18px", marginTop: 14 }}
            onClick={() => void addFolderToLibrary()}
          >
            <PlusIcon size={15} />
            <span>Add folder</span>
          </button>
        </div>
      ) : (
        <div className="folders-list">
          {folders.map((folder) => {
            const pct = Math.max(2, Math.round((folder.totalBytes / totalBytes) * 100));
            return (
              <div key={folder.id} className="pg-folder-card">
                <div className="pg-folder-top">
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
                        {folder.itemCount.toLocaleString()} items · {formatBytes(folder.totalBytes)} ({pct}%)
                        {folder.lastScannedAt
                          ? ` · Scanned ${formatShortDate(folder.lastScannedAt)}`
                          : " · Scanning…"}
                      </span>
                    </div>
                  </div>
                  <div className="folder-card-actions">
                    <Tooltip label="Open in Explorer">
                      <button
                        type="button"
                        className="icon-btn"
                        onClick={() => void revealItemInExplorer(folder.path)}
                        aria-label={`Open ${folder.label} in Explorer`}
                      >
                        <FolderOpenIcon size={16} />
                      </button>
                    </Tooltip>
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
                <div className="pg-folder-bar" aria-hidden="true">
                  <div className="pg-folder-bar-fill" style={{ width: `${pct}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      )}
      {dupOpen && <DuplicatesModal onClose={() => setDupOpen(false)} />}
    </section>
  );
}
