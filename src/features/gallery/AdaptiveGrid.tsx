import { useEffect, useMemo, useRef, useState } from "react";
import { CheckIcon, HeartFilledIcon, HeartIcon, PlayIcon } from "@/components/Icons";
import { ThumbnailImage } from "@/features/gallery/ThumbnailImage";
import { MediaItem } from "@/types";
import { cn } from "@/utils/cn";

const VIDEO_EXTS = new Set(["mp4", "m4v", "mov", "webm", "mkv", "avi"]);

interface AdaptiveGridProps {
  items: MediaItem[];
  targetRowHeight: number;
  gap: number;
  onOpenItem: (item: MediaItem) => void;
  onToggleFavorite?: (item: MediaItem) => void;
  onContextMenuItem?: (event: React.MouseEvent, item: MediaItem) => void;
  selectedIds?: Set<number>;
  onToggleSelect?: (item: MediaItem, shiftKey: boolean) => void;
}

interface LayoutTile {
  item: MediaItem;
  width: number;
  height: number;
}

interface LayoutRow {
  key: string;
  top: number;
  height: number;
  tiles: LayoutTile[];
}

const OVERSCAN_PX = 650;

function aspectRatioOf(item: MediaItem): number {
  if (item.aspectRatio && item.aspectRatio > 0.2 && item.aspectRatio < 5) {
    return Math.max(0.45, Math.min(2.8, item.aspectRatio));
  }
  if (item.width && item.height && item.height > 0) {
    return Math.max(0.45, Math.min(2.8, item.width / item.height));
  }
  return 1.33;
}

function findScrollParent(node: HTMLElement | null): HTMLElement | null {
  let curr = node?.parentElement ?? null;
  while (curr) {
    const overflowY = getComputedStyle(curr).overflowY;
    if (overflowY === "auto" || overflowY === "scroll") {
      return curr;
    }
    curr = curr.parentElement;
  }
  return null;
}

const ROW_RHYTHM = [1.46, 0.96, 1.24, 1.04];

/** Justified-row editorial layout: every tile respects its real aspect ratio while row heights
 * alternate rhythmically so galleries feel varied and sharp (like Windows 11 Photos / Lightroom). */
function buildJustifiedRows(
  items: MediaItem[],
  containerWidth: number,
  targetHeight: number,
  gap: number
): { rows: LayoutRow[]; totalHeight: number } {
  if (containerWidth <= 0 || items.length === 0) return { rows: [], totalHeight: 0 };

  const rows: LayoutRow[] = [];
  let currentRow: MediaItem[] = [];
  let ratioSum = 0;
  let runningTop = 0;

  const getRowTarget = (rowIndex: number) =>
    targetHeight * ROW_RHYTHM[rowIndex % ROW_RHYTHM.length];

  const flushRow = (isLast: boolean) => {
    if (currentRow.length === 0) return;
    const rowIdx = rows.length;
    const rowTarget = getRowTarget(rowIdx);
    const totalGap = gap * Math.max(currentRow.length - 1, 0);
    const availableW = Math.max(containerWidth - totalGap, 1);

    let rowHeight = availableW / ratioSum;
    const maxCap = rowIdx === 0 ? targetHeight * 1.78 : targetHeight * 1.62;
    const minCap = targetHeight * 0.68;

    if (isLast && rowHeight > maxCap) {
      rowHeight = Math.min(rowTarget * 1.15, maxCap);
    } else {
      rowHeight = Math.max(minCap, Math.min(rowHeight, maxCap));
    }

    const roundedH = Math.round(rowHeight);
    const tiles: LayoutTile[] = currentRow.map((item) => ({
      item,
      width: Math.max(56, Math.floor(aspectRatioOf(item) * rowHeight)),
      height: roundedH,
    }));

    // Close tiny rounding gaps so justified rows align razor-sharp to the right edge
    if ((!isLast || availableW / ratioSum <= maxCap) && tiles.length > 0) {
      const usedW = tiles.reduce((sum, t) => sum + t.width, 0) + totalGap;
      const diff = Math.floor(containerWidth - usedW);
      if (Math.abs(diff) <= tiles.length * 6) {
        tiles[tiles.length - 1].width = Math.max(56, tiles[tiles.length - 1].width + diff);
      }
    }

    rows.push({
      key: `${currentRow[0].id}-${rows.length}`,
      top: runningTop,
      height: roundedH,
      tiles,
    });

    runningTop += roundedH + gap;
    currentRow = [];
    ratioSum = 0;
  };

  for (const item of items) {
    const ar = aspectRatioOf(item);
    currentRow.push(item);
    ratioSum += ar;

    const rowTarget = getRowTarget(rows.length);
    const totalGap = gap * (currentRow.length - 1);
    const predictedWidth = ratioSum * rowTarget + totalGap;
    if (predictedWidth >= containerWidth * 0.86) {
      flushRow(false);
    }
  }

  flushRow(true);
  const totalHeight = rows.length > 0 ? runningTop - gap : 0;
  return { rows, totalHeight };
}

export function AdaptiveGrid({
  items,
  targetRowHeight,
  gap,
  onOpenItem,
  onToggleFavorite,
  onContextMenuItem,
  selectedIds,
  onToggleSelect,
}: AdaptiveGridProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [width, setWidth] = useState(0);
  const [visibleRange, setVisibleRange] = useState<{ start: number; end: number }>({
    start: -OVERSCAN_PX,
    end: 1800,
  });

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    setWidth(el.clientWidth);

    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry) {
        setWidth(Math.floor(entry.contentRect.width));
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const { rows, totalHeight } = useMemo(
    () => buildJustifiedRows(items, width, targetRowHeight, gap),
    [items, width, targetRowHeight, gap]
  );

  // Track visible window relative to the scroll container (.workspace) using rAF throttling
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const scrollEl = findScrollParent(el) ?? window;
    let rafId: number | null = null;

    const update = () => {
      rafId = null;
      const node = containerRef.current;
      if (!node) return;
      const rect = node.getBoundingClientRect();
      const viewportH =
        scrollEl instanceof HTMLElement ? scrollEl.clientHeight : window.innerHeight;
      const parentTop = scrollEl instanceof HTMLElement ? scrollEl.getBoundingClientRect().top : 0;

      const start = parentTop - rect.top - OVERSCAN_PX;
      const end = parentTop + viewportH - rect.top + OVERSCAN_PX;

      setVisibleRange((prev) =>
        Math.abs(prev.start - start) < 40 && Math.abs(prev.end - end) < 40 ? prev : { start, end }
      );
    };

    const onScrollOrResize = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(update);
    };

    update();
    scrollEl.addEventListener("scroll", onScrollOrResize, { passive: true });
    window.addEventListener("resize", onScrollOrResize, { passive: true });
    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      scrollEl.removeEventListener("scroll", onScrollOrResize);
      window.removeEventListener("resize", onScrollOrResize);
    };
  }, [totalHeight, width]);

  // Binary search / slice visible rows only — keeps DOM flat even at 50,000+ photos
  const visibleRows = useMemo(() => {
    if (rows.length <= 16) return rows;
    const startIdx = (() => {
      let lo = 0;
      let hi = rows.length - 1;
      let ans = 0;
      while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        if (rows[mid].top + rows[mid].height >= visibleRange.start) {
          ans = mid;
          hi = mid - 1;
        } else {
          lo = mid + 1;
        }
      }
      return ans;
    })();

    const out: LayoutRow[] = [];
    for (let i = startIdx; i < rows.length; i++) {
      if (rows[i].top > visibleRange.end) break;
      out.push(rows[i]);
    }
    return out;
  }, [rows, visibleRange]);

  const isSelecting = Boolean(selectedIds && selectedIds.size > 0);

  return (
    <div
      ref={containerRef}
      className={cn("adaptive-grid", isSelecting && "gallery-selecting")}
      style={{ position: "relative", height: totalHeight, width: "100%" }}
    >
      {visibleRows.map((row) => (
        <div
          key={row.key}
          className="adaptive-row"
          style={{
            position: "absolute",
            top: row.top,
            left: 0,
            right: 0,
            height: row.height,
          }}
        >
          {row.tiles.map(({ item, width: tileW, height: tileH }) => {
            const isSelected = Boolean(selectedIds?.has(item.id));
            const isVideo = VIDEO_EXTS.has(item.extension.toLowerCase());
            return (
              <div
                key={item.id}
                className={cn("photo-tile", isSelected && "photo-tile--selected")}
                style={{ width: tileW, height: tileH }}
                role="button"
                tabIndex={0}
                aria-label={item.fileName}
                onClick={(e) => {
                  if (onToggleSelect && (e.ctrlKey || e.metaKey || e.shiftKey || isSelecting)) {
                    onToggleSelect(item, e.shiftKey);
                    return;
                  }
                  onOpenItem(item);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onOpenItem(item);
                  }
                }}
                onContextMenu={(e) => {
                  if (!onContextMenuItem) return;
                  e.preventDefault();
                  onContextMenuItem(e, item);
                }}
              >
                <ThumbnailImage item={item} />
                {onToggleSelect && (
                  <button
                    type="button"
                    className={cn("tile-select-btn", isSelected && "tile-select-btn--checked")}
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleSelect(item, e.shiftKey);
                    }}
                    aria-label={isSelected ? "Deselect item" : "Select item"}
                    aria-pressed={isSelected}
                  >
                    {isSelected && <CheckIcon size={12} />}
                  </button>
                )}
                {onToggleFavorite && (
                  <button
                    type="button"
                    className={cn("tile-fav-btn", item.isFavorite && "tile-fav-btn--active")}
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleFavorite(item);
                    }}
                    aria-label={item.isFavorite ? "Remove from favorites" : "Add to favorites"}
                    aria-pressed={item.isFavorite}
                  >
                    {item.isFavorite ? <HeartFilledIcon size={14} /> : <HeartIcon size={14} />}
                  </button>
                )}
                {isVideo && (
                  <span className="tile-video-badge">
                    <PlayIcon size={9} />
                    <span>{item.extension.toUpperCase()}</span>
                  </span>
                )}
                <div className="photo-tile-overlay">
                  <span className="photo-tile-name">{item.fileName}</span>
                  {item.width && item.height && (
                    <span className="photo-tile-dim">
                      {item.width}×{item.height}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}
