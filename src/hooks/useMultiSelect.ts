import { useCallback, useEffect, useState } from "react";
import { MediaItem } from "@/types";

export function useMultiSelect(items: MediaItem[], active = true) {
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [lastId, setLastId] = useState<number | null>(null);

  const clearSelection = useCallback(() => {
    setSelectedIds(new Set());
    setLastId(null);
  }, []);

  const toggleOne = useCallback(
    (item: MediaItem, shiftKey = false) => {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        if (shiftKey && lastId !== null) {
          const fromIdx = items.findIndex((i) => i.id === lastId);
          const toIdx = items.findIndex((i) => i.id === item.id);
          if (fromIdx >= 0 && toIdx >= 0) {
            const [lo, hi] = fromIdx < toIdx ? [fromIdx, toIdx] : [toIdx, fromIdx];
            for (let i = lo; i <= hi; i++) {
              next.add(items[i].id);
            }
            return next;
          }
        }
        if (next.has(item.id)) {
          next.delete(item.id);
        } else {
          next.add(item.id);
        }
        return next;
      });
      setLastId(item.id);
    },
    [items, lastId]
  );

  const selectAll = useCallback(() => {
    setSelectedIds(new Set(items.map((i) => i.id)));
  }, [items]);

  // Ctrl+A selects all, Escape clears selection (ignored when typing in inputs)
  useEffect(() => {
    if (!active) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;

      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "a") {
        if (items.length > 0) {
          event.preventDefault();
          selectAll();
        }
      } else if (event.key === "Escape" && selectedIds.size > 0) {
        clearSelection();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [active, items.length, selectedIds.size, selectAll, clearSelection]);

  return {
    selectedIds,
    isSelecting: selectedIds.size > 0,
    toggleOne,
    selectAll,
    clearSelection,
  };
}
