import { ReactNode } from "react";
import {
  CommandIcon,
  FolderIcon,
  HeartIcon,
  HomeIcon,
  LayersIcon,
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
  onOpenCommand: () => void;
}

export function Sidebar({ onOpenCommand }: SidebarProps) {
  const { activeSection, setActiveSection } = useAppStore();

  return (
    <nav className="sidebar" aria-label="Primary navigation">
      <div className="sidebar-group">
        {PRIMARY_ITEMS.map((item) => {
          const isActive = activeSection === item.id;
          return (
            <Tooltip key={item.id} label={item.label} placement="right">
              <button
                type="button"
                className={cn("nav-item", isActive && "nav-item--active")}
                onClick={() => setActiveSection(item.id)}
                aria-label={item.label}
                aria-current={isActive ? "page" : undefined}
              >
                {item.icon}
              </button>
            </Tooltip>
          );
        })}
      </div>

      <div className="sidebar-footer">
        <Tooltip label="Command palette" shortcut="Ctrl+K" placement="right">
          <button
            type="button"
            className="nav-item"
            onClick={onOpenCommand}
            aria-label="Open command palette"
          >
            <CommandIcon size={18} />
          </button>
        </Tooltip>
        <div className="sidebar-divider" aria-hidden="true" />
        <Tooltip label="Settings" placement="right">
          <button
            type="button"
            className={cn("nav-item", activeSection === "settings" && "nav-item--active")}
            onClick={() => setActiveSection("settings")}
            aria-label="Settings"
            aria-current={activeSection === "settings" ? "page" : undefined}
          >
            <SettingsIcon size={20} />
          </button>
        </Tooltip>
      </div>
    </nav>
  );
}
