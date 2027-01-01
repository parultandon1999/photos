import { useEffect, useRef, useState } from "react";
import {
  CheckIcon,
  CloseIcon,
  FolderIcon,
  GridIcon,
  ImageIcon,
  ListIcon,
  PlusIcon,
  SearchIcon,
  SortFilterIcon,
} from "@/components/Icons";
import { Tooltip } from "@/components/Tooltip";
import { useAppStore } from "@/stores/appStore";
import { SortField } from "@/types";
import { cn } from "@/utils/cn";

const SORT_OPTIONS: Array<{ field: SortField; label: string }> = [
  { field: "date", label: "Date taken" },
  { field: "name", label: "Filename" },
  { field: "size", label: "File size" },
  { field: "resolution", label: "Resolution" },
  { field: "format", label: "Format" },
];

const FORMAT_FILTERS: Array<{ id: string; label: string }> = [
  { id: "all", label: "All" },
  { id: "jpeg", label: "JPEG" },
  { id: "png", label: "PNG" },
  { id: "webp", label: "WebP" },
  { id: "gif", label: "GIF" },
  { id: "svg", label: "SVG" },
  { id: "raw", label: "RAW" },
];

export function Toolbar() {
  const {
    searchQuery,
    setSearchQuery,
    viewMode,
    setViewMode,
    sortField,
    setSortField,
    sortDirection,
    setSortDirection,
    formatFilter,
    setFormatFilter,
    searchInputRef,
    addFolderToLibrary,
    openImageViewer,
  } = useAppStore();

  const [sortOpen, setSortOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const sortRef = useRef<HTMLDivElement | null>(null);
  const addRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!sortOpen && !addOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (sortRef.current && !sortRef.current.contains(target)) {
        setSortOpen(false);
      }
      if (addRef.current && !addRef.current.contains(target)) {
        setAddOpen(false);
      }
    };
    window.addEventListener("mousedown", handleClickOutside);
    return () => window.removeEventListener("mousedown", handleClickOutside);
  }, [sortOpen, addOpen]);

  const handleToggleView = () => {
    setViewMode(viewMode === "grid" ? "list" : "grid");
  };

  return (
    <div className="toolbar">
      <div className="search-pill" role="search">
        <span className="search-pill-icon">
          <SearchIcon size={15} />
        </span>
        <input
          ref={searchInputRef}
          type="text"
          className="search-pill-input"
          placeholder="Search photos..."
          value={searchQuery}
          onChange={(event) => setSearchQuery(event.target.value)}
          aria-label="Search photos"
        />
        {searchQuery ? (
          <button
            type="button"
            className="search-clear-btn"
            onClick={() => setSearchQuery("")}
            aria-label="Clear search"
          >
            <CloseIcon size={12} />
          </button>
        ) : (
          <span className="search-pill-hint" aria-hidden="true">
            /
          </span>
        )}
      </div>

      <Tooltip label={viewMode === "grid" ? "Switch to list view" : "Switch to grid view"}>
        <button
          type="button"
          className="icon-btn"
          onClick={handleToggleView}
          aria-label={viewMode === "grid" ? "Switch to list view" : "Switch to grid view"}
        >
          {viewMode === "grid" ? <GridIcon size={18} /> : <ListIcon size={18} />}
        </button>
      </Tooltip>

      <div className="popover-anchor" ref={sortRef}>
        <Tooltip label="Sort & filter">
          <button
            type="button"
            className={cn("icon-btn icon-btn-dot", sortOpen && "icon-btn--active")}
            onClick={() => {
              setAddOpen(false);
              setSortOpen((prev) => !prev);
            }}
            aria-label="Sort and filter"
            aria-expanded={sortOpen}
          >
            <SortFilterIcon size={18} />
            {formatFilter !== "all" && <span className="filter-active-dot" aria-hidden="true" />}
          </button>
        </Tooltip>

        {sortOpen && (
          <div className="popover" role="menu" aria-label="Sort and filter options" style={{ minWidth: 238 }}>
            <div className="popover-section-label">Filter format</div>
            <div className="filter-chips">
              {FORMAT_FILTERS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  className={cn("filter-chip", formatFilter === f.id && "filter-chip--active")}
                  onClick={() => setFormatFilter(f.id)}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <div className="popover-divider" />
            <div className="popover-section-label">Sort by</div>
            {SORT_OPTIONS.map((option) => (
              <button
                key={option.field}
                type="button"
                role="menuitemradio"
                aria-checked={sortField === option.field}
                className={cn("popover-item", sortField === option.field && "popover-item--active")}
                onClick={() => {
                  setSortField(option.field);
                  setSortOpen(false);
                }}
              >
                <span>{option.label}</span>
                {sortField === option.field && <CheckIcon size={14} />}
              </button>
            ))}
            <div className="popover-divider" />
            <div className="popover-section-label">Order</div>
            <button
              type="button"
              role="menuitemradio"
              aria-checked={sortDirection === "desc"}
              className={cn("popover-item", sortDirection === "desc" && "popover-item--active")}
              onClick={() => {
                setSortDirection("desc");
                setSortOpen(false);
              }}
            >
              <span>Descending</span>
              {sortDirection === "desc" && <CheckIcon size={14} />}
            </button>
            <button
              type="button"
              role="menuitemradio"
              aria-checked={sortDirection === "asc"}
              className={cn("popover-item", sortDirection === "asc" && "popover-item--active")}
              onClick={() => {
                setSortDirection("asc");
                setSortOpen(false);
              }}
            >
              <span>Ascending</span>
              {sortDirection === "asc" && <CheckIcon size={14} />}
            </button>
          </div>
        )}
      </div>

      <div className="popover-anchor" ref={addRef}>
        <Tooltip label="Import or open">
          <button
            type="button"
            className="primary-circle-btn"
            onClick={() => {
              setSortOpen(false);
              setAddOpen((prev) => !prev);
            }}
            aria-label="Import folder or open image"
            aria-expanded={addOpen}
          >
            <PlusIcon size={18} />
          </button>
        </Tooltip>

        {addOpen && (
          <div className="popover" role="menu" aria-label="Import options">
            <button
              type="button"
              role="menuitem"
              className="popover-item"
              onClick={() => {
                setAddOpen(false);
                void addFolderToLibrary();
              }}
            >
              <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                <FolderIcon size={15} />
                Add folder to library
              </span>
            </button>
            <button
              type="button"
              role="menuitem"
              className="popover-item"
              onClick={() => {
                setAddOpen(false);
                void openImageViewer();
              }}
            >
              <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                <ImageIcon size={15} />
                Open single image
              </span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
