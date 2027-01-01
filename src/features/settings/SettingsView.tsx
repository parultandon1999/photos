import { ReactNode, useEffect, useState } from "react";
import {
  BrandMarkIcon,
  CommandIcon,
  CopyIcon,
  FolderIcon,
  GridIcon,
  InfoIcon,
  ListIcon,
  MonitorIcon,
  MoonIcon,
  PaletteIcon,
  ResetIcon,
  SlidersIcon,
  SunIcon,
  TrashIcon,
  WallpaperIcon,
} from "@/components/Icons";
import {
  getSupportedFormats,
  getWindowsIntegrationStatus,
  openWindowsDefaultApps,
  registerWindowsIntegration,
  setWindowMica,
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

type SettingsTab = "appearance" | "library" | "windows" | "shortcuts" | "about";

const NAV_TABS: Array<{ id: SettingsTab; label: string; desc: string; icon: ReactNode }> = [
  { id: "appearance", label: "Appearance", desc: "Theme, density & motion", icon: <PaletteIcon size={16} /> },
  { id: "library", label: "Library & Cache", desc: "Defaults, sorting & storage", icon: <FolderIcon size={16} /> },
  { id: "windows", label: "Windows", desc: "Context menu & default app", icon: <WallpaperIcon size={16} /> },
  { id: "shortcuts", label: "Shortcuts", desc: "View & customize hotkeys", icon: <CommandIcon size={16} /> },
  { id: "about", label: "About", desc: "Version, decoders & config", icon: <InfoIcon size={16} /> },
];

const THEME_OPTIONS: Array<{ value: ThemeMode; label: string; sub: string; icon: ReactNode }> = [
  { value: "light", label: "Light", sub: "Pure crisp white", icon: <SunIcon size={14} /> },
  { value: "dark", label: "Dark", sub: "Deep charcoal", icon: <MoonIcon size={14} /> },
  { value: "system", label: "System", sub: "Match Windows", icon: <MonitorIcon size={14} /> },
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

const CUSTOMIZABLE_SHORTCUTS: Array<{ key: string; label: string; note?: string }> = [
  { key: "prevImage", label: "Previous image" },
  { key: "nextImage", label: "Next image" },
  { key: "zoomIn", label: "Zoom in" },
  { key: "zoomOut", label: "Zoom out" },
  { key: "fitWindow", label: "Fit to window" },
  { key: "actualSize", label: "Actual size (100%)" },
  { key: "rotateRight", label: "Rotate right", note: "Hold Shift to rotate left" },
  { key: "flipHorizontal", label: "Flip horizontal" },
  { key: "flipVertical", label: "Flip vertical" },
  { key: "fullscreen", label: "Toggle fullscreen" },
  { key: "toggleInfo", label: "Toggle Info & histogram" },
  { key: "toggleEditor", label: "Toggle Editing Studio" },
  { key: "toggleFavorite", label: "Toggle favorite" },
  { key: "toggleSlideshow", label: "Slideshow play / pause" },
];

const FIXED_SHORTCUT_GROUPS: Array<{
  title: string;
  items: Array<{ label: string; keys: string }>;
}> = [
  {
    title: "Editing Studio",
    items: [
      { label: "Undo last edit", keys: "Ctrl + Z" },
      { label: "Redo edit", keys: "Ctrl + Y  /  Ctrl + Shift + Z" },
      { label: "Peek original image", keys: "\\" },
      { label: "Rotate left", keys: "Shift + R" },
    ],
  },
  {
    title: "Gallery & Global",
    items: [
      { label: "Open command palette", keys: "Ctrl + K" },
      { label: "Focus search bar", keys: "Ctrl + F  /  /" },
      { label: "Select all visible items", keys: "Ctrl + A" },
      { label: "Multi-select individual / range", keys: "Ctrl + Click  /  Shift + Click" },
      { label: "Close viewer / modal / clear search", keys: "Esc" },
    ],
  },
];

function formatKeyLabel(key: string): string {
  if (key === " ") return "Space";
  if (key === "ArrowLeft") return "←";
  if (key === "ArrowRight") return "→";
  if (key === "ArrowUp") return "↑";
  if (key === "ArrowDown") return "↓";
  return key.length === 1 ? key.toUpperCase() : key;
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

  const [activeTab, setActiveTab] = useState<SettingsTab>("appearance");
  const [formats, setFormats] = useState<FormatDescriptor[]>([]);
  const [formatView, setFormatView] = useState<"all" | "active" | "other">("all");
  const [winStatus, setWinStatus] = useState<WindowsIntegrationStatus | null>(null);
  const [recordingKey, setRecordingKey] = useState<string | null>(null);
  const [micaEnabled, setMicaEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem("photos.mica") === "1";
    } catch {
      return false;
    }
  });

  const handleToggleMica = () => {
    const next = !micaEnabled;
    setMicaEnabled(next);
    try {
      localStorage.setItem("photos.mica", next ? "1" : "0");
    } catch {
      // Ignore storage failure
    }
    document.documentElement.setAttribute("data-mica", next ? "on" : "off");
    void setWindowMica(next);
    showToast(next ? "Enabled Windows 11 Mica translucency" : "Switched to solid canvas");
  };

  useEffect(() => {
    getWindowsIntegrationStatus()
      .then(setWinStatus)
      .catch(() => {});
    getSupportedFormats()
      .then(setFormats)
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!recordingKey) return;
    const onKey = (event: KeyboardEvent) => {
      event.preventDefault();
      event.stopPropagation();
      if (event.key === "Escape") {
        setRecordingKey(null);
        return;
      }
      if (["Control", "Shift", "Alt", "Meta"].includes(event.key)) return;
      const next = { ...(settings.shortcuts ?? DEFAULT_SHORTCUTS), [recordingKey]: event.key };
      updateSettings({ shortcuts: next });
      setRecordingKey(null);
      showToast(`Shortcut updated to ${formatKeyLabel(event.key)}`);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [recordingKey, settings.shortcuts, updateSettings, showToast]);

  const supportedCount = formats.filter((f) => f.status === "supported").length;
  const filteredFormats = formats.filter((f) => {
    if (formatView === "active") return f.status === "supported";
    if (formatView === "other") return f.status !== "supported";
    return true;
  });

  const handleCopyPath = (text: string) => {
    navigator.clipboard
      .writeText(text)
      .then(() => showToast("Copied path to clipboard"))
      .catch(() => showToast("Could not copy path"));
  };

  return (
    <section className="sp-root" aria-label="Settings">
      <div className="page-header" style={{ marginBottom: 18 }}>
        <div className="page-header-left">
          <h1 className="page-title">Settings</h1>
          <p className="page-subtitle">Personalize appearance, library defaults, and keyboard shortcuts</p>
        </div>
      </div>

      <div className="sp-layout">
        {/* Left Windows 11 Settings Category Nav */}
        <aside className="sp-nav" aria-label="Settings categories">
          {NAV_TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                className={cn("sp-nav-item", active && "sp-nav-item--active")}
                onClick={() => {
                  setRecordingKey(null);
                  setActiveTab(tab.id);
                }}
                aria-current={active ? "page" : undefined}
              >
                <span className="sp-nav-icon">{tab.icon}</span>
                <span className="sp-nav-text">
                  <span className="sp-nav-label">{tab.label}</span>
                  <span className="sp-nav-desc">{tab.desc}</span>
                </span>
              </button>
            );
          })}
        </aside>

        {/* Right Animated Content Pane */}
        <div className="sp-content">
          {/* APPEARANCE */}
          {activeTab === "appearance" && (
            <div key="appearance" className="sp-pane">
              <div className="sp-pane-head">
                <h2>Appearance</h2>
                <p>Tune how Photos looks across light, dark, and Windows system themes.</p>
              </div>

              <div className="sp-card">
                <div className="sp-card-label">Theme Mode · Active: {resolvedTheme}</div>
                <div className="sp-theme-grid" role="radiogroup" aria-label="Theme">
                  {THEME_OPTIONS.map((opt) => {
                    const active = settings.theme === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        className={cn("sp-theme-card", active && "sp-theme-card--active")}
                        onClick={() => updateSettings({ theme: opt.value })}
                      >
                        <div className={cn("sp-theme-preview", `sp-theme-preview--${opt.value}`)} aria-hidden="true">
                          <span className="sp-tp-rail" />
                          <span className="sp-tp-body">
                            <span className="sp-tp-tile" />
                            <span className="sp-tp-tile" />
                            <span className="sp-tp-tile" />
                            <span className="sp-tp-tile" />
                          </span>
                        </div>
                        <div className="sp-theme-meta">
                          <span className="sp-theme-title">
                            {opt.icon}
                            <span>{opt.label}</span>
                          </span>
                          <span className="sp-theme-sub">{opt.sub}</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="sp-card sp-card--rows">
                <div className="sp-row">
                  <div className="sp-row-info">
                    <span className="sp-row-title">Interface density</span>
                    <span className="sp-row-desc">Controls workspace padding and spacing between photo tiles.</span>
                  </div>
                  <div className="sp-seg" role="radiogroup" aria-label="Interface density">
                    {DENSITY_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        role="radio"
                        aria-checked={settings.density === opt.value}
                        className={cn("sp-seg-btn", settings.density === opt.value && "sp-seg-btn--active")}
                        onClick={() => updateSettings({ density: opt.value })}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="sp-row">
                  <div className="sp-row-info">
                    <span className="sp-row-title">Thumbnail size</span>
                    <span className="sp-row-desc">Target row height for justified gallery grids.</span>
                  </div>
                  <div className="sp-range-wrap">
                    <input
                      type="range"
                      className="st-slider-input-plain"
                      min={120}
                      max={360}
                      step={10}
                      value={settings.thumbnailSize}
                      onChange={(e) => updateSettings({ thumbnailSize: Number(e.target.value) })}
                      aria-label="Thumbnail target size"
                    />
                    <span className="sp-pill-val">{settings.thumbnailSize}px</span>
                  </div>
                </div>

                <div className="sp-row">
                  <div className="sp-row-info">
                    <span className="sp-row-title">Windows 11 Mica translucency</span>
                    <span className="sp-row-desc">Let your desktop wallpaper subtly tint the window chrome (Windows 11 22H2+).</span>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={micaEnabled}
                    className={cn("st-switch", micaEnabled && "st-switch--on")}
                    onClick={handleToggleMica}
                  >
                    <span className="st-switch-thumb" />
                  </button>
                </div>

                <div className="sp-row">
                  <div className="sp-row-info">
                    <span className="sp-row-title">Animations &amp; motion</span>
                    <span className="sp-row-desc">Smooth Fluent spring transitions across views and Studio tools.</span>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={!settings.reducedMotion}
                    className={cn("st-switch", !settings.reducedMotion && "st-switch--on")}
                    onClick={() => updateSettings({ reducedMotion: !settings.reducedMotion })}
                  >
                    <span className="st-switch-thumb" />
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* LIBRARY & CACHE */}
          {activeTab === "library" && (
            <div key="library" className="sp-pane">
              <div className="sp-pane-head">
                <h2>Library &amp; Cache</h2>
                <p>Manage default browsing behavior, slideshow timing, and local thumbnail storage.</p>
              </div>

              {libraryStats && (
                <div className="sp-stat-grid">
                  <div className="sp-stat-card">
                    <span className="sp-stat-label">Indexed items</span>
                    <span className="sp-stat-val">{libraryStats.totalItems.toLocaleString()}</span>
                  </div>
                  <div className="sp-stat-card">
                    <span className="sp-stat-label">Watched folders</span>
                    <span className="sp-stat-val">{libraryStats.totalFolders}</span>
                  </div>
                  <div className="sp-stat-card">
                    <span className="sp-stat-label">Library size</span>
                    <span className="sp-stat-val">{formatBytes(libraryStats.totalBytes)}</span>
                  </div>
                  <div className="sp-stat-card">
                    <span className="sp-stat-label">Thumbnail cache</span>
                    <span className="sp-stat-val">{formatBytes(libraryStats.thumbCacheBytes)}</span>
                  </div>
                </div>
              )}

              <div className="sp-card sp-card--rows">
                <div className="sp-row">
                  <div className="sp-row-info">
                    <span className="sp-row-title">Default view mode</span>
                    <span className="sp-row-desc">Choose how collections open on launch.</span>
                  </div>
                  <div className="sp-seg" role="radiogroup" aria-label="Default view mode">
                    <button
                      type="button"
                      role="radio"
                      aria-checked={settings.defaultViewMode === "grid"}
                      className={cn("sp-seg-btn", settings.defaultViewMode === "grid" && "sp-seg-btn--active")}
                      onClick={() => setViewMode("grid")}
                    >
                      <GridIcon size={13} />
                      <span>Grid</span>
                    </button>
                    <button
                      type="button"
                      role="radio"
                      aria-checked={settings.defaultViewMode === "list"}
                      className={cn("sp-seg-btn", settings.defaultViewMode === "list" && "sp-seg-btn--active")}
                      onClick={() => setViewMode("list")}
                    >
                      <ListIcon size={13} />
                      <span>List</span>
                    </button>
                  </div>
                </div>

                <div className="sp-row">
                  <div className="sp-row-info">
                    <span className="sp-row-title">Default sort order</span>
                    <span className="sp-row-desc">Primary ordering used in gallery views.</span>
                  </div>
                  <div className="sp-seg sp-seg--wrap" role="radiogroup" aria-label="Default sorting">
                    {SORT_FIELDS.map((field) => (
                      <button
                        key={field.value}
                        type="button"
                        role="radio"
                        aria-checked={settings.defaultSortField === field.value}
                        className={cn("sp-seg-btn", settings.defaultSortField === field.value && "sp-seg-btn--active")}
                        onClick={() => setSortField(field.value)}
                      >
                        {field.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="sp-row">
                  <div className="sp-row-info">
                    <span className="sp-row-title">Slideshow interval</span>
                    <span className="sp-row-desc">Seconds between automatic photo transitions.</span>
                  </div>
                  <div className="sp-range-wrap">
                    <input
                      type="range"
                      className="st-slider-input-plain"
                      min={1}
                      max={15}
                      step={1}
                      value={settings.slideshowIntervalSec ?? 4}
                      onChange={(e) => updateSettings({ slideshowIntervalSec: Number(e.target.value) })}
                      aria-label="Slideshow interval seconds"
                    />
                    <span className="sp-pill-val">{settings.slideshowIntervalSec ?? 4}s</span>
                  </div>
                </div>

                <div className="sp-row">
                  <div className="sp-row-info">
                    <span className="sp-row-title">Clear disk thumbnail cache</span>
                    <span className="sp-row-desc">Originals stay untouched; thumbnails regenerate automatically as you browse.</span>
                  </div>
                  <button
                    type="button"
                    className="outline-btn"
                    style={{ gap: 6, height: 34 }}
                    onClick={() => {
                      clearCache()
                        .then((freed) => showToast(`Cleared ${formatBytes(freed)} from thumbnail cache`))
                        .catch(() => showToast("Failed to clear thumbnail cache"));
                    }}
                  >
                    <TrashIcon size={14} />
                    <span>Clear cache</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* WINDOWS INTEGRATION */}
          {activeTab === "windows" && (
            <div key="windows" className="sp-pane">
              <div className="sp-pane-head">
                <h2>Windows Integration</h2>
                <p>Connect Photos with File Explorer, Open With, and Windows Default Apps.</p>
              </div>

              <div className="sp-card sp-card--rows">
                <div className="sp-row">
                  <div className="sp-row-info">
                    <span className="sp-row-title" style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                      <span>Explorer context menu &amp; Open With</span>
                      {winStatus?.supported && (
                        <span className={cn("sp-status-badge", winStatus.registered && "sp-status-badge--ok")}>
                          {winStatus.registered ? "Active" : "Not registered"}
                        </span>
                      )}
                    </span>
                    <span className="sp-row-desc">
                      {!winStatus?.supported
                        ? "Available on Windows desktop builds."
                        : winStatus.registered
                        ? "“Open in Photos” appears when right-clicking image files in File Explorer."
                        : "Adds “Open in Photos” to image right-click menus and registers app capabilities."}
                    </span>
                  </div>
                  {winStatus?.supported && (
                    winStatus.registered ? (
                      <button
                        type="button"
                        className="outline-btn"
                        style={{ height: 34 }}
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
                        className="st-auto-btn"
                        style={{ width: "auto", padding: "0 16px", height: 34 }}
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
                    )
                  )}
                </div>

                <div className="sp-row">
                  <div className="sp-row-info">
                    <span className="sp-row-title">Default photo viewer</span>
                    <span className="sp-row-desc">
                      Open Windows Settings to set Photos as your default viewer for JPG, PNG, WebP, HEIC, AVIF, RAW, and more.
                    </span>
                  </div>
                  <button
                    type="button"
                    className="outline-btn"
                    style={{ height: 34 }}
                    onClick={() => {
                      openWindowsDefaultApps().catch((err) => showToast(String(err)));
                    }}
                  >
                    Open Default Apps
                  </button>
                </div>

                <div className="sp-row">
                  <div className="sp-row-info">
                    <span className="sp-row-title">Windows 11 top-level right-click menu</span>
                    <span className="sp-row-desc">
                      Classic registry entries sit inside “Show more options” on Windows 11. Optional sparse MSIX scripts are bundled in{" "}
                      <code className="sp-code">src-tauri\msix\</code>.
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* KEYBOARD SHORTCUTS */}
          {activeTab === "shortcuts" && (
            <div key="shortcuts" className="sp-pane">
              <div className="sp-pane-head" style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12 }}>
                <div>
                  <h2>Keyboard Shortcuts</h2>
                  <p>View every shortcut or click any key below to rebind it.</p>
                </div>
                <button
                  type="button"
                  className="outline-btn"
                  style={{ height: 32, fontSize: 12, gap: 6, flexShrink: 0 }}
                  onClick={() => {
                    setRecordingKey(null);
                    updateSettings({ shortcuts: DEFAULT_SHORTCUTS });
                    showToast("Shortcuts reset to defaults");
                  }}
                >
                  <ResetIcon size={12} />
                  <span>Reset defaults</span>
                </button>
              </div>

              <div className="sp-card">
                <div className="sp-card-label">
                  <SlidersIcon size={12} />
                  <span>Viewer &amp; Navigation (Customizable)</span>
                </div>
                <div className="sp-shortcut-list">
                  {CUSTOMIZABLE_SHORTCUTS.map((entry) => {
                    const bound = (settings.shortcuts ?? DEFAULT_SHORTCUTS)[entry.key] ?? "";
                    const isRec = recordingKey === entry.key;
                    return (
                      <div key={entry.key} className="sp-shortcut-row">
                        <div className="sp-shortcut-info">
                          <span className="sp-shortcut-label">{entry.label}</span>
                          {entry.note && <span className="sp-shortcut-note">{entry.note}</span>}
                        </div>
                        <button
                          type="button"
                          className={cn("sp-keycap-btn", isRec && "sp-keycap-btn--recording")}
                          onClick={() => setRecordingKey(isRec ? null : entry.key)}
                        >
                          {isRec ? "Press any key…" : formatKeyLabel(bound)}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              {FIXED_SHORTCUT_GROUPS.map((group) => (
                <div key={group.title} className="sp-card">
                  <div className="sp-card-label">{group.title}</div>
                  <div className="sp-shortcut-list">
                    {group.items.map((item) => (
                      <div key={item.label} className="sp-shortcut-row">
                        <span className="sp-shortcut-label">{item.label}</span>
                        <span className="sp-keycap-static">{item.keys}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* ABOUT & DECODERS */}
          {activeTab === "about" && (
            <div key="about" className="sp-pane">
              <div className="sp-about-hero">
                <div className="sp-about-icon">
                  <BrandMarkIcon size={28} />
                </div>
                <div className="sp-about-meta">
                  <h2>{appInfo?.name ?? "Photos"}</h2>
                  <p>Fast, minimal 64-bit desktop photo viewer, library manager, and offline AI studio.</p>
                  <div className="sp-about-pills">
                    <span className="sp-meta-pill">Version {appInfo?.version ?? "0.1.0"}</span>
                    <span className="sp-meta-pill">{appInfo ? `${appInfo.platform} · ${appInfo.arch}` : "Windows · x64"}</span>
                    <span className="sp-meta-pill">{supportedCount} active decoders</span>
                  </div>
                </div>
              </div>

              {appInfo?.configPath && (
                <div className="sp-card sp-card--rows">
                  <div className="sp-row">
                    <div className="sp-row-info" style={{ minWidth: 0 }}>
                      <span className="sp-row-title">Settings file location</span>
                      <span className="sp-row-desc sp-code" style={{ display: "block", marginTop: 2, overflowWrap: "anywhere" }}>
                        {appInfo.configPath}
                      </span>
                    </div>
                    <button
                      type="button"
                      className="outline-btn"
                      style={{ height: 32, gap: 6, flexShrink: 0 }}
                      onClick={() => handleCopyPath(appInfo.configPath)}
                    >
                      <CopyIcon size={13} />
                      <span>Copy</span>
                    </button>
                  </div>
                </div>
              )}

              {formats.length > 0 && (
                <div className="sp-card">
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
                    <span className="sp-card-label" style={{ marginBottom: 0 }}>
                      Decoder Registry ({supportedCount} active / {formats.length} formats)
                    </span>
                    <div className="sp-seg">
                      {(["all", "active", "other"] as const).map((mode) => (
                        <button
                          key={mode}
                          type="button"
                          className={cn("sp-seg-btn", formatView === mode && "sp-seg-btn--active")}
                          onClick={() => setFormatView(mode)}
                        >
                          {mode === "all" ? "All" : mode === "active" ? "Active" : "Other"}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="formats-grid" style={{ marginTop: 6 }}>
                    {filteredFormats.map((format) => {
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
                              title={active ? "Active decoder" : format.note}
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
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
