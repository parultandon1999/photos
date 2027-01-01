import { ReactNode } from "react";
import {
  CommandIcon,
  FolderIcon,
  HeartIcon,
  HomeIcon,
  LayersIcon,
  PanelLeftIcon,
  PersonIcon,
  PinIcon,
  SettingsIcon,
} from "@/components/Icons";
import { Tooltip } from "@/components/Tooltip";
import { useAppStore } from "@/stores/appStore";
import { NavSection } from "@/types";
import { cn } from "@/utils/cn";

interface NavItemConfig {
  id: NavSection;
  label: string;
  icon: ReactNode;
}

const PRIMARY_ITEMS: NavItemConfig[] = [
  { id: "all", label: "All Photos", icon: <HomeIcon size={20} /> },
  { id: "favorites", label: "Favorites", icon: <HeartIcon size={20} /> },
  { id: "albums", label: "Albums", icon: <LayersIcon size={20} /> },
  { id: "people", label: "People", icon: <PersonIcon size={20} /> },
  { id: "places", label: "Places", icon: <PinIcon size={20} /> },
  { id: "folders", label: "Folders", icon: <FolderIcon size={20} /> },
];

interface SidebarProps {
  expanded: boolean;
  onToggleExpand: () => void;
  onOpenCommand: () => void;
}

export function Sidebar({ expanded, onToggleExpand, onOpenCommand }: SidebarProps) {
  const { activeSection, setActiveSection, libraryStats, albums, smartCounts, folders } = useAppStore();

  const countFor = (id: NavSection): number | null => {
    switch (id) {
      case "all":
        return libraryStats?.totalItems ?? null;
      case "favorites":
        return libraryStats?.favoriteCount ?? null;
      case "albums":
        return albums.length > 0 ? albums.length : null;
      case "places":
        return smartCounts.geotagged > 0 ? smartCounts.geotagged : null;
      case "folders":
        return folders.length > 0 ? folders.length : null;
      default:
        return null;
    }
  };

  const renderItem = (
    label: string,
    icon: ReactNode,
    isActive: boolean,
    onClick: () => void,
    count?: number | null
  ) => {
    const btn = (
      <button
        type="button"
        className={cn(
          "nav-item",
          expanded && "nav-item--expanded",
          isActive && "nav-item--active"
        )}
        onClick={onClick}
        aria-label={label}
        aria-current={isActive ? "page" : undefined}
      >
        <span className="nav-item-icon">{icon}</span>
        {expanded && (
          <>
            <span className="nav-item-label">{label}</span>
            {count !== null && count !== undefined && count > 0 && (
              <span className="nav-item-count">{count.toLocaleString()}</span>
            )}
          </>
        )}
      </button>
    );

    if (expanded) return btn;
    return (
      <Tooltip key={label} label={label} placement="right">
        {btn}
      </Tooltip>
    );
  };

  return (
    <nav className={cn("sidebar", expanded && "sidebar--expanded")} aria-label="Primary navigation">
      <div className="sidebar-group">
        {expanded ? (
          <button
            type="button"
            className="nav-item nav-item--expanded nav-toggle-btn"
            onClick={onToggleExpand}
            aria-label="Collapse sidebar"
            aria-expanded={expanded}
          >
            <span className="nav-item-icon">
              <PanelLeftIcon size={18} />
            </span>
            <span className="nav-item-label">Collapse</span>
          </button>
        ) : (
          <Tooltip label="Expand sidebar" placement="right">
            <button
              type="button"
              className="nav-item nav-toggle-btn"
              onClick={onToggleExpand}
              aria-label="Expand sidebar"
              aria-expanded={expanded}
            >
              <span className="nav-item-icon">
                <PanelLeftIcon size={18} />
              </span>
            </button>
          </Tooltip>
        )}

        <div className="sidebar-divider" aria-hidden="true" />

        {PRIMARY_ITEMS.map((item) => {
          const isActive = activeSection === item.id;
          return (
            <div key={item.id} className="sidebar-item-wrap">
              {renderItem(
                item.label,
                item.icon,
                isActive,
                () => setActiveSection(item.id),
                countFor(item.id)
              )}
            </div>
          );
        })}
      </div>

      <div className="sidebar-footer">
        <div className="sidebar-item-wrap">
          {renderItem("Commands", <CommandIcon size={18} />, false, onOpenCommand)}
        </div>
        <div className="sidebar-divider" aria-hidden="true" />
        <div className="sidebar-item-wrap">
          {renderItem("Settings", <SettingsIcon size={20} />, activeSection === "settings", () =>
            setActiveSection("settings")
          )}
        </div>
      </div>
    </nav>
  );
}
