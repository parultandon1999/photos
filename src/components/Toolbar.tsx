import { useEffect, useRef, useState } from "react";
import {
  CheckIcon,
  CloseIcon,
  GridIcon,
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
    searchInputRef,
    showToast,
  } = useAppStore();

  const [sortOpen, setSortOpen] = useState(false);
  const sortRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!sortOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (sortRef.current && !sortRef.current.contains(event.target as Node)) {
        setSortOpen(false);
      }
    };
    window.addEventListener("mousedown", handleClickOutside);
    return () => window.removeEventListener("mousedown", handleClickOutside);
  }, [sortOpen]);

  const handleToggleView = () => {
    setViewMode(viewMode === "grid" ? "list" : "grid");
  };

  const handleImportClick = () => {
    showToast("Folder importing will be added in Phase 3 (Library).");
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
        <Tooltip label="Sort & order">
          <button
            type="button"
            className={cn("icon-btn", sortOpen && "icon-btn--active")}
            onClick={() => setSortOpen((prev) => !prev)}
            aria-label="Sort and filter"
            aria-expanded={sortOpen}
          >
            <SortFilterIcon size={18} />
          </button>
        </Tooltip>

        {sortOpen && (
          <div className="popover" role="menu" aria-label="Sort options">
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

      <Tooltip label="Import photos">
        <button
          type="button"
          className="primary-circle-btn"
          onClick={handleImportClick}
          aria-label="Import photos"
        >
          <PlusIcon size={18} />
        </button>
      </Tooltip>
    </div>
  );
}
