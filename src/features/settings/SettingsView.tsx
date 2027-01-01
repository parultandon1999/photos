import { useEffect, useState } from "react";
import { MonitorIcon, MoonIcon, SunIcon } from "@/components/Icons";
import {
  getSupportedFormats,
  getWindowsIntegrationStatus,
  openWindowsDefaultApps,
  registerWindowsIntegration,
  unregisterWindowsIntegration,
} from "@/services/tauriClient";
import { useAppStore } from "@/stores/appStore";
import {
  DEFAULT_SHORTCUTS,
  DensityMode,
  FormatDescriptor,
  SortField,
  ThemeMode,
  WindowsIntegrationStatus,
} from "@/types";
import { formatBytes } from "@/utils/formatters";
import { cn } from "@/utils/cn";

const THEME_OPTIONS: Array<{ value: ThemeMode; label: string; icon: React.ReactNode }> = [
  { value: "light", label: "Light", icon: <SunIcon size={14} /> },
  { value: "dark", label: "Dark", icon: <MoonIcon size={14} /> },
  { value: "system", label: "System", icon: <MonitorIcon size={14} /> },
];

const DENSITY_OPTIONS: Array<{ value: DensityMode; label: string }> = [
  { value: "compact", label: "Compact" },
  { value: "comfortable", label: "Comfortable" },
  { value: "spacious", label: "Spacious" },
];

const SORT_FIELDS: Array<{ value: SortField; label: string }> = [
  { value: "date", label: "Date" },
  { value: "name", label: "Name" },
  { value: "size", label: "Size" },
  { value: "resolution", label: "Resolution" },
  { value: "format", label: "Format" },
];

const SHORTCUT_LABELS: Array<{ key: string; label: string }> = [
  { key: "prevImage", label: "Previous image" },
  { key: "nextImage", label: "Next image" },
  { key: "zoomIn", label: "Zoom in" },
  { key: "zoomOut", label: "Zoom out" },
  { key: "fitWindow", label: "Fit to window" },
  { key: "actualSize", label: "Actual size (100%)" },
  { key: "rotateRight", label: "Rotate right" },
  { key: "flipHorizontal", label: "Flip horizontal" },
  { key: "flipVertical", label: "Flip vertical" },
  { key: "fullscreen", label: "Fullscreen" },
  { key: "toggleInfo", label: "Info & histogram" },
  { key: "toggleFavorite", label: "Toggle favorite" },
  { key: "toggleEditor", label: "Toggle editor" },
  { key: "toggleSlideshow", label: "Slideshow play/pause" },
];

function formatKeyLabel(key: string): string {
  if (key === " ") return "Space";
  if (key === "ArrowLeft") return "←";
  if (key === "ArrowRight") return "→";
  return key.toUpperCase();
}

export function SettingsView() {
  const {
    settings,
    updateSettings,
    setSortField,
    setViewMode,
    appInfo,
    resolvedTheme,
    libraryStats,
    clearCache,
    showToast,
  } = useAppStore();
  const [formats, setFormats] = useState<FormatDescriptor[]>([]);
  const [winStatus, setWinStatus] = useState<WindowsIntegrationStatus | null>(null);
  const [recordingKey, setRecordingKey] = useState<string | null>(null);

  useEffect(() => {
    getWindowsIntegrationStatus()
      .then(setWinStatus)
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!recordingKey) return;
    const onKey = (event: KeyboardEvent) => {
      event.preventDefault();
      if (event.key === "Escape") {
        setRecordingKey(null);
        return;
      }
      const next = { ...(settings.shortcuts ?? DEFAULT_SHORTCUTS), [recordingKey]: event.key };
      updateSettings({ shortcuts: next });
      setRecordingKey(null);
      showToast("Shortcut updated");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [recordingKey, settings.shortcuts, updateSettings, showToast]);

  useEffect(() => {
    getSupportedFormats()
      .then(setFormats)
      .catch(() => {});
  }, []);

  const supportedCount = formats.filter((f) => f.status === "supported").length;

  return (
    <section aria-label="Settings">
      <div className="page-header">
        <div className="page-header-left">
          <h1 className="page-title">Settings</h1>
          <p className="page-subtitle">Preferences are saved automatically between launches</p>
        </div>
      </div>

      <div className="settings-container">
        <div className="settings-section">
          <h2 className="settings-section-title">Appearance</h2>

          <div className="settings-row">
            <div className="settings-row-info">
              <span className="settings-row-label">Theme</span>
              <span className="settings-row-desc">
                Warm off-white light theme or deep charcoal dark theme (active: {resolvedTheme})
              </span>
            </div>
            <div className="segmented" role="radiogroup" aria-label="Theme">
              {THEME_OPTIONS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  role="radio"
                  aria-checked={settings.theme === option.value}
                  className={cn(
                    "segmented-btn",
                    settings.theme === option.value && "segmented-btn--active"
                  )}
                  onClick={() => updateSettings({ theme: option.value })}
                >
                  {option.icon}
                  <span>{option.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="settings-row">
            <div className="settings-row-info">
              <span className="settings-row-label">Interface density</span>
              <span className="settings-row-desc">Controls workspace padding and grid spacing</span>
            </div>
            <div className="segmented" role="radiogroup" aria-label="Interface density">
              {DENSITY_OPTIONS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  role="radio"
                  aria-checked={settings.density === option.value}
                  className={cn(
                    "segmented-btn",
                    settings.density === option.value && "segmented-btn--active"
                  )}
                  onClick={() => updateSettings({ density: option.value })}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>

          <div className="settings-row">
            <div className="settings-row-info">
              <span className="settings-row-label">Thumbnail target size</span>
              <span className="settings-row-desc">
                Default tile height used by the adaptive gallery grid in Phase 3
              </span>
            </div>
            <div className="range-control">
              <input
                type="range"
                className="range-slider"
                min={120}
                max={360}
                step={10}
                value={settings.thumbnailSize}
                onChange={(event) => updateSettings({ thumbnailSize: Number(event.target.value) })}
                aria-label="Thumbnail target size"
              />
              <span className="range-value">{settings.thumbnailSize}px</span>
            </div>
          </div>

          <div className="settings-row">
            <div className="settings-row-info">
              <span className="settings-row-label">Motion</span>
              <span className="settings-row-desc">Minimize subtle UI transitions</span>
            </div>
            <div className="segmented" role="radiogroup" aria-label="Motion preference">
              <button
                type="button"
                role="radio"
                aria-checked={!settings.reducedMotion}
                className={cn("segmented-btn", !settings.reducedMotion && "segmented-btn--active")}
                onClick={() => updateSettings({ reducedMotion: false })}
              >
                Standard
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={settings.reducedMotion}
                className={cn("segmented-btn", settings.reducedMotion && "segmented-btn--active")}
                onClick={() => updateSettings({ reducedMotion: true })}
              >
                Reduced
              </button>
            </div>
          </div>
        </div>

        <div className="settings-section">
          <h2 className="settings-section-title">Gallery Defaults</h2>

          <div className="settings-row">
            <div className="settings-row-info">
              <span className="settings-row-label">Default view mode</span>
              <span className="settings-row-desc">Choose how collections open on launch</span>
            </div>
            <div className="segmented" role="radiogroup" aria-label="Default view mode">
              <button
                type="button"
                role="radio"
                aria-checked={settings.defaultViewMode === "grid"}
                className={cn(
                  "segmented-btn",
                  settings.defaultViewMode === "grid" && "segmented-btn--active"
                )}
                onClick={() => setViewMode("grid")}
              >
                Grid
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={settings.defaultViewMode === "list"}
                className={cn(
                  "segmented-btn",
                  settings.defaultViewMode === "list" && "segmented-btn--active"
                )}
                onClick={() => setViewMode("list")}
              >
                List
              </button>
            </div>
          </div>

          <div className="settings-row">
            <div className="settings-row-info">
              <span className="settings-row-label">Default sorting</span>
              <span className="settings-row-desc">Primary order for gallery items</span>
            </div>
            <div className="segmented" role="radiogroup" aria-label="Default sorting">
              {SORT_FIELDS.map((field) => (
                <button
                  key={field.value}
                  type="button"
                  role="radio"
                  aria-checked={settings.defaultSortField === field.value}
                  className={cn(
                    "segmented-btn",
                    settings.defaultSortField === field.value && "segmented-btn--active"
                  )}
                  onClick={() => setSortField(field.value)}
                >
                  {field.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {winStatus?.supported && (
          <div className="settings-section">
            <h2 className="settings-section-title">Windows Integration</h2>

            <div className="settings-row">
              <div className="settings-row-info">
                <span className="settings-row-label">
                  Explorer context menu &amp; Open With
                </span>
                <span className="settings-row-desc">
                  {winStatus.registered
                    ? "Registered — “Open in Photos” appears on image right-click and in Default Apps."
                    : "Register “Open in Photos” on image files, Open With menu, and Default Apps (no admin required)."}
                </span>
              </div>
              <div style={{ display: "flex", gap: 8, flexShrink: 0 }}>
                {winStatus.registered ? (
                  <button
                    type="button"
                    className="outline-btn"
                    onClick={() => {
                      unregisterWindowsIntegration()
                        .then((s) => {
                          setWinStatus(s);
                          showToast("Removed Windows integration");
                        })
                        .catch((err) => showToast(String(err)));
                    }}
                  >
                    Remove
                  </button>
                ) : (
                  <button
                    type="button"
                    className="secondary-btn"
                    style={{ marginTop: 0 }}
                    onClick={() => {
                      registerWindowsIntegration()
                        .then((s) => {
                          setWinStatus(s);
                          showToast("Registered Photos in Windows Explorer");
                        })
                        .catch((err) => showToast(String(err)));
                    }}
                  >
                    Register
                  </button>
                )}
              </div>
            </div>

            <div className="settings-row">
              <div className="settings-row-info">
                <span className="settings-row-label">Default photo app</span>
                <span className="settings-row-desc">
                  Open Windows Settings to set Photos as your default viewer for JPG, PNG, WebP, SVG, and more.
                </span>
              </div>
              <button
                type="button"
                className="outline-btn"
                onClick={() => {
                  openWindowsDefaultApps().catch((err) => showToast(String(err)));
                }}
              >
                Open Default Apps
              </button>
            </div>

            <div className="settings-row">
              <div className="settings-row-info">
                <span className="settings-row-label">Windows 11 top-level right-click menu</span>
                <span className="settings-row-desc">
                  To promote “Open in Photos” out of “Show more options”, run{" "}
                  <code style={{ fontFamily: "var(--font-mono)", fontSize: "var(--text-xs)" }}>
                    src-tauri\msix\register-win11-menu.ps1
                  </code>{" "}
                  as Administrator (packs &amp; signs the sparse MSIX with your local Windows SDK).
                </span>
              </div>
            </div>
          </div>
        )}

        {libraryStats && (
          <div className="settings-section">
            <h2 className="settings-section-title">Library & Cache</h2>

            <div className="settings-row">
              <div className="settings-row-info">
                <span className="settings-row-label">Indexed library</span>
                <span className="settings-row-desc">
                  {libraryStats.totalItems.toLocaleString()} items across {libraryStats.totalFolders}{" "}
                  {libraryStats.totalFolders === 1 ? "folder" : "folders"} (
                  {formatBytes(libraryStats.totalBytes)})
                </span>
              </div>
            </div>

            <div className="settings-row">
              <div className="settings-row-info">
                <span className="settings-row-label">Thumbnail cache</span>
                <span className="settings-row-desc">
                  {formatBytes(libraryStats.thumbCacheBytes)} cached on disk (auto-rebuilt as needed)
                </span>
              </div>
              <button
                type="button"
                className="outline-btn"
                onClick={() => {
                  clearCache()
                    .then((freed) => showToast(`Cleared ${formatBytes(freed)} from thumbnail cache`))
                    .catch(() => showToast("Failed to clear thumbnail cache"));
                }}
              >
                Clear cache
              </button>
            </div>
          </div>
        )}

        <div className="settings-section">
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <h2 className="settings-section-title" style={{ borderBottom: "none", paddingBottom: 0 }}>
              Slideshow & Shortcuts
            </h2>
            <button
              type="button"
              className="scan-cancel-btn"
              onClick={() => {
                updateSettings({ shortcuts: DEFAULT_SHORTCUTS });
                showToast("Shortcuts reset to defaults");
              }}
            >
              Reset shortcuts
            </button>
          </div>
          <div className="settings-row">
            <div className="settings-row-info">
              <span className="settings-row-label">Slideshow interval</span>
              <span className="settings-row-desc">Seconds between automatic image transitions</span>
            </div>
            <div className="range-control">
              <input
                type="range"
                className="range-slider"
                min={1}
                max={15}
                step={1}
                value={settings.slideshowIntervalSec ?? 4}
                onChange={(e) => updateSettings({ slideshowIntervalSec: Number(e.target.value) })}
                aria-label="Slideshow interval seconds"
              />
              <span className="range-value">{settings.slideshowIntervalSec ?? 4}s</span>
            </div>
          </div>
          <div className="shortcut-grid">
            {SHORTCUT_LABELS.map((entry) => {
              const bound = (settings.shortcuts ?? DEFAULT_SHORTCUTS)[entry.key] ?? "";
              const isRec = recordingKey === entry.key;
              return (
                <div key={entry.key} className="shortcut-row">
                  <span className="shortcut-label">{entry.label}</span>
                  <button
                    type="button"
                    className={cn("shortcut-key-btn", isRec && "shortcut-key-btn--recording")}
                    onClick={() => setRecordingKey(isRec ? null : entry.key)}
                  >
                    {isRec ? "Press key…" : formatKeyLabel(bound)}
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {formats.length > 0 && (
          <div className="settings-section">
            <h2 className="settings-section-title">
              Decoder Registry ({supportedCount} active / {formats.length} detected)
            </h2>
            <div className="formats-grid">
              {formats.map((format) => {
                const active = format.status === "supported";
                return (
                  <div key={format.id} className="format-chip">
                    <div className="format-chip-top">
                      <span className="format-chip-name">{format.label}</span>
                      <span
                        className={cn(
                          "format-status-dot",
                          active ? "format-status-dot--supported" : "format-status-dot--planned"
                        )}
                        title={active ? "Active pure-Rust decoder" : format.note}
                      />
                    </div>
                    <span className="format-chip-ext">
                      {format.extensions.map((e) => `.${e}`).join(" ")}
                    </span>
                    <span className="format-chip-note">
                      {active ? "Active" : format.note}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div className="settings-section">
          <h2 className="settings-section-title">About</h2>

          <div className="settings-row">
            <div className="settings-row-info">
              <span className="settings-row-label">{appInfo?.name ?? "Photos"}</span>
              <span className="settings-row-desc">
                Version {appInfo?.version ?? "0.1.0"} · {appInfo?.phase ?? "Phase 2 — Image Engine"}
              </span>
            </div>
            <span className="range-value" style={{ minWidth: "auto" }}>
              {appInfo ? `${appInfo.platform} / ${appInfo.arch}` : "—"}
            </span>
          </div>

          {appInfo?.configPath && (
            <div className="settings-row">
              <div className="settings-row-info">
                <span className="settings-row-label">Settings file</span>
                <span
                  className="settings-row-desc"
                  style={{ fontFamily: "var(--font-mono)", fontSize: "var(--text-xs)" }}
                >
                  {appInfo.configPath}
                </span>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
