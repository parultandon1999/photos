import { useEffect, useMemo, useRef, useState } from "react";
import { ThumbnailImage } from "@/features/gallery/ThumbnailImage";
import { MediaItem } from "@/types";

interface AdaptiveGridProps {
  items: MediaItem[];
  targetRowHeight: number;
  gap: number;
  onOpenItem: (item: MediaItem) => void;
}

interface LayoutTile {
  item: MediaItem;
  width: number;
  height: number;
}

interface LayoutRow {
  key: string;
  height: number;
  tiles: LayoutTile[];
}

function aspectRatioOf(item: MediaItem): number {
  if (item.aspectRatio && item.aspectRatio > 0.2 && item.aspectRatio < 5) {
    return item.aspectRatio;
  }
  if (item.width && item.height && item.height > 0) {
    return Math.max(0.35, Math.min(4.0, item.width / item.height));
  }
  return 1.33;
}

/** Justified-row adaptive layout preserving natural aspect ratios just like the reference UI. */
function buildJustifiedRows(
  items: MediaItem[],
  containerWidth: number,
  targetHeight: number,
  gap: number
): LayoutRow[] {
  if (containerWidth <= 0 || items.length === 0) return [];

  const rows: LayoutRow[] = [];
  let currentRow: MediaItem[] = [];
  let ratioSum = 0;

  const flushRow = (isLast: boolean) => {
    if (currentRow.length === 0) return;
    const totalGap = gap * Math.max(currentRow.length - 1, 0);
    const availableW = Math.max(containerWidth - totalGap, 1);

    let rowHeight = availableW / ratioSum;
    // Prevent a sparse trailing row from stretching into giant thumbnails
    if (isLast && rowHeight > targetHeight * 1.35) {
      rowHeight = targetHeight;
    } else {
      rowHeight = Math.max(targetHeight * 0.65, Math.min(rowHeight, targetHeight * 1.55));
    }

    const tiles: LayoutTile[] = currentRow.map((item) => ({
      item,
      width: Math.max(48, Math.floor(aspectRatioOf(item) * rowHeight)),
      height: Math.round(rowHeight),
    }));

    // Distribute rounding pixels across the last tile when row is justified
    if (!isLast && tiles.length > 0) {
      const usedW = tiles.reduce((sum, t) => sum + t.width, 0) + totalGap;
      const diff = Math.floor(containerWidth - usedW);
      if (Math.abs(diff) <= tiles.length * 4) {
        tiles[tiles.length - 1].width = Math.max(48, tiles[tiles.length - 1].width + diff);
      }
    }

    rows.push({
      key: `${currentRow[0].id}-${rows.length}`,
      height: Math.round(rowHeight),
      tiles,
    });

    currentRow = [];
    ratioSum = 0;
  };

  for (const item of items) {
    const ar = aspectRatioOf(item);
    currentRow.push(item);
    ratioSum += ar;

    const totalGap = gap * (currentRow.length - 1);
    const predictedWidth = ratioSum * targetHeight + totalGap;
    if (predictedWidth >= containerWidth) {
      flushRow(false);
    }
  }

  flushRow(true);
  return rows;
}

export function AdaptiveGrid({ items, targetRowHeight, gap, onOpenItem }: AdaptiveGridProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [width, setWidth] = useState(0);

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

  const rows = useMemo(
    () => buildJustifiedRows(items, width, targetRowHeight, gap),
    [items, width, targetRowHeight, gap]
  );

  return (
    <div ref={containerRef} className="adaptive-grid">
      {rows.map((row) => (
        <div key={row.key} className="adaptive-row" style={{ height: row.height }}>
          {row.tiles.map(({ item, width: tileW, height: tileH }) => (
            <button
              key={item.id}
              type="button"
              className="photo-tile"
              style={{ width: tileW, height: tileH }}
              onClick={() => onOpenItem(item)}
              aria-label={item.fileName}
            >
              <ThumbnailImage item={item} />
              <div className="photo-tile-overlay">
                <span className="photo-tile-name">{item.fileName}</span>
                {item.width && item.height && (
                  <span className="photo-tile-dim">
                    {item.width}×{item.height}
                  </span>
                )}
              </div>
            </button>
          ))}
        </div>
      ))}
    </div>
  );
}
