import { useEffect, useMemo, useRef, useState } from "react";
import {
  DuplicateIcon,
  FolderIcon,
  GridIcon,
  HeartIcon,
  HomeIcon,
  ImageIcon,
  LayersIcon,
  MoonIcon,
  PersonIcon,
  PinIcon,
  RefreshIcon,
  SearchIcon,
  SettingsIcon,
  SunIcon,
} from "@/components/Icons";
import { useAppStore } from "@/stores/appStore";
import { cn } from "@/utils/cn";

interface CommandItem {
  id: string;
  group: "Navigate" | "Actions" | "Photos";
  label: string;
  shortcut?: string;
  icon: React.ReactNode;
  run: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
}

export function CommandPalette({ open, onClose }: CommandPaletteProps) {
  const {
    setActiveSection,
    addFolderToLibrary,
    openImageViewer,
    viewMode,
    setViewMode,
    settings,
    updateSettings,
    rescanAll,
    clearCache,
    showToast,
    libraryItems,
    openFromLibraryList,
  } = useAppStore();

  const [query, setQuery] = useState("");
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setQuery("");
      setActiveIdx(0);
      window.setTimeout(() => inputRef.current?.focus(), 0);
    }
  }, [open]);

  const commands = useMemo<CommandItem[]>(() => {
    const base: CommandItem[] = [
      { id: "nav-all", group: "Navigate", label: "All Photos", icon: <HomeIcon size={15} />, run: () => setActiveSection("all") },
      { id: "nav-fav", group: "Navigate", label: "Favorites", icon: <HeartIcon size={15} />, run: () => setActiveSection("favorites") },
      { id: "nav-albums", group: "Navigate", label: "Albums & Smart Collections", icon: <LayersIcon size={15} />, run: () => setActiveSection("albums") },
      { id: "nav-people", group: "Navigate", label: "People (Offline Face Scan)", icon: <PersonIcon size={15} />, run: () => setActiveSection("people") },
      { id: "nav-places", group: "Navigate", label: "Places (GPS Map Groups)", icon: <PinIcon size={15} />, run: () => setActiveSection("places") },
      { id: "nav-folders", group: "Navigate", label: "Folders & Duplicates", icon: <FolderIcon size={15} />, run: () => setActiveSection("folders") },
      { id: "nav-settings", group: "Navigate", label: "Settings & Windows Integration", icon: <SettingsIcon size={15} />, run: () => setActiveSection("settings") },
      { id: "act-add-folder", group: "Actions", label: "Add folder to library…", icon: <FolderIcon size={15} />, run: () => void addFolderToLibrary() },
      { id: "act-open-img", group: "Actions", label: "Open single image or video…", icon: <ImageIcon size={15} />, run: () => void openImageViewer() },
      {
        id: "act-theme",
        group: "Actions",
        label: settings.theme === "dark" ? "Switch to Light theme" : "Switch to Dark theme",
        icon: settings.theme === "dark" ? <SunIcon size={15} /> : <MoonIcon size={15} />,
        run: () => updateSettings({ theme: settings.theme === "dark" ? "light" : "dark" }),
      },
      {
        id: "act-view",
        group: "Actions",
        label: viewMode === "grid" ? "Switch gallery to List view" : "Switch gallery to Grid view",
        icon: <GridIcon size={15} />,
        run: () => setViewMode(viewMode === "grid" ? "list" : "grid"),
      },
      { id: "act-rescan", group: "Actions", label: "Rescan all library folders", icon: <RefreshIcon size={15} />, run: () => void rescanAll() },
      {
        id: "act-dupes",
        group: "Actions",
        label: "Open Folders → Find duplicates",
        icon: <DuplicateIcon size={15} />,
        run: () => setActiveSection("folders"),
      },
      {
        id: "act-clear-cache",
        group: "Actions",
        label: "Clear thumbnail disk cache",
        icon: <RefreshIcon size={15} />,
        run: () => {
          void clearCache().then(() => showToast("Thumbnail cache cleared"));
        },
      },
    ];

    const q = query.trim().toLowerCase();
    const filteredBase = q
      ? base.filter((c) => c.label.toLowerCase().includes(q) || c.group.toLowerCase().includes(q))
      : base;

    const matchingPhotos: CommandItem[] = q
      ? libraryItems
          .filter((i) => i.fileName.toLowerCase().includes(q) || i.formatLabel.toLowerCase().includes(q))
          .slice(0, 6)
          .map((item) => ({
            id: `photo-${item.id}`,
            group: "Photos",
            label: item.fileName,
            shortcut: item.formatLabel,
            icon: <ImageIcon size={15} />,
            run: () => openFromLibraryList(item.path, libraryItems.map((l) => l.path)),
          }))
      : [];

    return [...filteredBase, ...matchingPhotos];
  }, [
    query,
    setActiveSection,
    addFolderToLibrary,
    openImageViewer,
    settings.theme,
    updateSettings,
    viewMode,
    setViewMode,
    rescanAll,
    clearCache,
    showToast,
    libraryItems,
    openFromLibraryList,
  ]);

  useEffect(() => {
    setActiveIdx(0);
  }, [query]);

  if (!open) return null;

  const grouped = new Map<string, CommandItem[]>();
  for (const c of commands) {
    const arr = grouped.get(c.group) ?? [];
    arr.push(c);
    grouped.set(c.group, arr);
  }

  let runningIdx = -1;

  return (
    <div
      className="cmd-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="cmd-dialog"
        role="dialog"
        aria-label="Command palette"
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.preventDefault();
            onClose();
          } else if (e.key === "ArrowDown") {
            e.preventDefault();
            setActiveIdx((prev) => Math.min(commands.length - 1, prev + 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActiveIdx((prev) => Math.max(0, prev - 1));
          } else if (e.key === "Enter" && commands[activeIdx]) {
            e.preventDefault();
            const target = commands[activeIdx];
            onClose();
            target.run();
          }
        }}
      >
        <div className="cmd-input-row">
          <SearchIcon size={16} />
          <input
            ref={inputRef}
            type="text"
            className="cmd-input"
            placeholder="Jump to view, run an action, or find a photo…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <span className="cmd-kbd">Esc</span>
        </div>

        <div className="cmd-list">
          {commands.length === 0 ? (
            <div style={{ padding: 20, textAlign: "center", fontSize: 13, color: "var(--text-muted)" }}>
              No matching commands or photos
            </div>
          ) : (
            Array.from(grouped.entries()).map(([groupName, groupItems]) => (
              <div key={groupName}>
                <div className="cmd-group-label">{groupName}</div>
                {groupItems.map((item) => {
                  runningIdx += 1;
                  const isAct = runningIdx === activeIdx;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      className={cn("cmd-item", isAct && "cmd-item--active")}
                      onMouseEnter={() => {
                        const realIdx = commands.findIndex((c) => c.id === item.id);
                        if (realIdx >= 0) setActiveIdx(realIdx);
                      }}
                      onClick={() => {
                        onClose();
                        item.run();
                      }}
                    >
                      <span className="cmd-item-left">
                        {item.icon}
                        <span className="cmd-item-title">{item.label}</span>
                      </span>
                      {item.shortcut && <span className="cmd-kbd">{item.shortcut}</span>}
                    </button>
                  );
                })}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
