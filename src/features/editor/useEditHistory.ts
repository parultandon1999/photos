import { useCallback, useEffect, useRef, useState } from "react";
import { MarkupItem } from "@/features/editor/BrushOverlay";
import { BrushStroke, DEFAULT_EDIT_RECIPE, EditRecipe } from "@/types";

export interface EditorSnapshot {
  recipe: EditRecipe;
  editedPreviewUrl: string | null;
  strokes: BrushStroke[];
  markups: MarkupItem[];
}

export interface HistoryEntry {
  id: number;
  label: string;
  timestamp: number;
  snapshot: EditorSnapshot;
}

export interface HistoryPushOptions {
  /** Identical keys pushed within `coalesceMs` replace the active entry instead of spamming steps. */
  coalesceKey?: string;
  coalesceMs?: number;
}

const MAX_HISTORY_STEPS = 80;
const DEFAULT_COALESCE_MS = 650;

function makeInitialSnapshot(recipe: EditRecipe = DEFAULT_EDIT_RECIPE): EditorSnapshot {
  return {
    recipe: { ...recipe },
    editedPreviewUrl: null,
    strokes: [],
    markups: [],
  };
}

function collectUrls(entries: HistoryEntry[]): Set<string> {
  const set = new Set<string>();
  for (const e of entries) {
    if (e.snapshot.editedPreviewUrl) set.add(e.snapshot.editedPreviewUrl);
  }
  return set;
}

function revokeUnreferenced(removed: HistoryEntry[], remaining: HistoryEntry[]) {
  const stillUsed = collectUrls(remaining);
  const seen = new Set<string>();
  for (const e of removed) {
    const u = e.snapshot.editedPreviewUrl;
    if (u && !stillUsed.has(u) && !seen.has(u)) {
      seen.add(u);
      URL.revokeObjectURL(u);
    }
  }
}

export function describeRecipeDiff(prev: EditRecipe, next: EditRecipe): {
  label: string;
  coalesceKey?: string;
} {
  const labels: Partial<Record<keyof EditRecipe, string>> = {
    exposure: "Exposure",
    brightness: "Brightness",
    contrast: "Contrast",
    saturation: "Saturation",
    temperature: "Temperature",
    tint: "Tint",
    sharpness: "Sharpness",
    highlights: "Highlights",
    shadows: "Shadows",
    whites: "Whites",
    blacks: "Blacks",
    vibrance: "Vibrance",
    clarity: "Clarity",
    vignette: "Vignette",
    grain: "Film Grain",
    fade: "Fade",
    blur: "Soft Blur",
    blackAndWhite: "Black & White",
    rotation: "Rotate",
    straighten: "Straighten",
    flipH: "Flip Horizontal",
    flipV: "Flip Vertical",
  };

  const changed: Array<keyof EditRecipe> = [];
  for (const key of Object.keys(next) as Array<keyof EditRecipe>) {
    if (prev[key] !== next[key]) changed.push(key);
  }

  if (changed.length === 0) return { label: "Adjustment" };

  // Crop box change
  if (
    changed.every((k) => k === "cropX" || k === "cropY" || k === "cropW" || k === "cropH")
  ) {
    const isFull =
      next.cropX <= 0.001 && next.cropY <= 0.001 && next.cropW >= 0.999 && next.cropH >= 0.999;
    return {
      label: isFull ? "Crop Reset" : "Crop",
      coalesceKey: "crop",
    };
  }

  // Single slider or toggle
  if (changed.length === 1) {
    const k = changed[0];
    const name = labels[k] ?? k;
    const v = next[k];
    if (typeof v === "boolean") {
      return { label: v ? `${name} On` : `${name} Off` };
    }
    if (k === "rotation") {
      const deg = ((v % 360) + 360) % 360;
      return { label: `Rotate ${deg}°` };
    }
    if (k === "straighten") {
      const sign = v > 0 ? "+" : "";
      return { label: `Straighten ${sign}${v.toFixed(1)}°`, coalesceKey: "slider:straighten" };
    }
    const sign = v > 0 ? "+" : "";
    return { label: `${name} ${sign}${v}`, coalesceKey: `slider:${k}` };
  }

  return { label: "Adjustments" };
}

interface HistoryState {
  entries: HistoryEntry[];
  index: number;
}

/**
 * Unified, Photoshop/Lightroom-grade edit history hook:
 * - Tracks recipe (including rotation/flip/crop), raster previews (AI cutout, erase, blur, markup), strokes & markups.
 * - Reference-counts blob URLs so Undo/Redo works instantaneously on AI cutouts without leaking memory.
 * - Coalesces continuous slider drags into a single clean undo step.
 * - Supports instant jump-to-any-step via History Timeline popover.
 */
export function useEditHistory() {
  const nextIdRef = useRef(1);
  const lastPushRef = useRef<{ key?: string; time: number }>({ time: 0 });
  const [state, setState] = useState<HistoryState>(() => ({
    entries: [
      {
        id: 0,
        label: "Original",
        timestamp: Date.now(),
        snapshot: makeInitialSnapshot(),
      },
    ],
    index: 0,
  }));

  const stateRef = useRef(state);
  stateRef.current = state;

  // Revoke any remaining blob URLs on unmount
  useEffect(() => {
    return () => {
      revokeUnreferenced(stateRef.current.entries, []);
    };
  }, []);

  const currentEntry = state.entries[state.index] ?? state.entries[0];
  const current = currentEntry.snapshot;
  const canUndo = state.index > 0;
  const canRedo = state.index < state.entries.length - 1;
  const undoLabel = canUndo ? state.entries[state.index].label : null;
  const redoLabel = canRedo ? state.entries[state.index + 1].label : null;

  /** Reset history cleanly when opening a new image or loading its saved recipe. */
  const resetHistory = useCallback((initialRecipe: EditRecipe = DEFAULT_EDIT_RECIPE, label = "Original") => {
    const prevEntries = stateRef.current.entries;
    const fresh: HistoryEntry = {
      id: nextIdRef.current++,
      label,
      timestamp: Date.now(),
      snapshot: makeInitialSnapshot(initialRecipe),
    };
    revokeUnreferenced(prevEntries, [fresh]);
    lastPushRef.current = { time: 0 };
    setState({ entries: [fresh], index: 0 });
  }, []);

  /** Commit a full new snapshot (or coalesce into the current step when dragging the same slider). */
  const commit = useCallback(
    (
      updater: (prev: EditorSnapshot) => EditorSnapshot,
      label: string,
      options?: HistoryPushOptions
    ) => {
      const now = Date.now();
      const coalesceKey = options?.coalesceKey;
      const coalesceMs = options?.coalesceMs ?? DEFAULT_COALESCE_MS;

      setState((prevState) => {
        const activeEntry = prevState.entries[prevState.index];
        const nextSnap = updater(activeEntry.snapshot);

        // Determine if we should coalesce with the current top entry
        const canCoalesce =
          Boolean(coalesceKey) &&
          prevState.index > 0 &&
          prevState.index === prevState.entries.length - 1 &&
          lastPushRef.current.key === coalesceKey &&
          now - lastPushRef.current.time < coalesceMs;

        lastPushRef.current = { key: coalesceKey, time: now };

        if (canCoalesce) {
          const updatedEntries = prevState.entries.slice();
          updatedEntries[prevState.index] = {
            ...activeEntry,
            label,
            timestamp: now,
            snapshot: nextSnap,
          };
          revokeUnreferenced([activeEntry], updatedEntries);
          return { entries: updatedEntries, index: prevState.index };
        }

        // Branch forward: drop any redo entries after current index
        const kept = prevState.entries.slice(0, prevState.index + 1);
        const dropped = prevState.entries.slice(prevState.index + 1);

        const newEntry: HistoryEntry = {
          id: nextIdRef.current++,
          label,
          timestamp: now,
          snapshot: nextSnap,
        };

        let nextEntries = [...kept, newEntry];
        // Enforce bounded history while always preserving index 0 ("Original")
        if (nextEntries.length > MAX_HISTORY_STEPS) {
          const removeCount = nextEntries.length - MAX_HISTORY_STEPS;
          const evicted = nextEntries.slice(1, 1 + removeCount);
          dropped.push(...evicted);
          nextEntries = [nextEntries[0], ...nextEntries.slice(1 + removeCount)];
        }

        if (dropped.length > 0) {
          revokeUnreferenced(dropped, nextEntries);
        }

        return {
          entries: nextEntries,
          index: nextEntries.length - 1,
        };
      });
    },
    []
  );

  /** Update the current root/active snapshot silently (e.g. async saved recipe load on open). */
  const hydrateInitialRecipe = useCallback((saved: EditRecipe) => {
    setState((prevState) => {
      if (prevState.entries.length !== 1) return prevState;
      return {
        entries: [
          {
            ...prevState.entries[0],
            label: "Original (Saved)",
            snapshot: { ...prevState.entries[0].snapshot, recipe: { ...saved } },
          },
        ],
        index: 0,
      };
    });
  }, []);

  const undo = useCallback((): HistoryEntry | null => {
    const s = stateRef.current;
    if (s.index <= 0) return null;
    const undone = s.entries[s.index];
    lastPushRef.current = { time: 0 };
    setState({ entries: s.entries, index: s.index - 1 });
    return undone;
  }, []);

  const redo = useCallback((): HistoryEntry | null => {
    const s = stateRef.current;
    if (s.index >= s.entries.length - 1) return null;
    const redone = s.entries[s.index + 1];
    lastPushRef.current = { time: 0 };
    setState({ entries: s.entries, index: s.index + 1 });
    return redone;
  }, []);

  const jumpTo = useCallback((targetIndex: number): HistoryEntry | null => {
    const s = stateRef.current;
    const clamped = Math.max(0, Math.min(s.entries.length - 1, targetIndex));
    if (clamped === s.index) return null;
    lastPushRef.current = { time: 0 };
    setState({ entries: s.entries, index: clamped });
    return s.entries[clamped];
  }, []);

  return {
    entries: state.entries,
    index: state.index,
    current,
    canUndo,
    canRedo,
    undoLabel,
    redoLabel,
    resetHistory,
    hydrateInitialRecipe,
    commit,
    undo,
    redo,
    jumpTo,
  };
}
