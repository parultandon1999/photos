import { useEffect, useMemo, useRef, useState } from "react";
import { ThumbnailImage } from "@/features/gallery/ThumbnailImage";
import { decodeImageToBlobUrl } from "@/services/tauriClient";
import { MediaItem } from "@/types";
import { cn } from "@/utils/cn";

interface FilmstripBarProps {
  siblings: string[];
  currentIndex: number;
  libraryByPath: Map<string, MediaItem>;
  onSelectIndex: (index: number) => void;
}

const WINDOW_RADIUS = 22;

// Small LRU cache for filmstrip thumbnails opened outside the indexed SQLite library
const standaloneCache = new Map<string, string>();

function StandaloneThumb({ path }: { path: string }) {
  const [url, setUrl] = useState<string | null>(() => standaloneCache.get(path) ?? null);
  const ext = path.split(".").pop()?.toUpperCase() ?? "";

  useEffect(() => {
    if (standaloneCache.has(path)) {
      setUrl(standaloneCache.get(path)!);
      return;
    }
    let cancelled = false;
    decodeImageToBlobUrl(path, null, 128)
      .then((blob) => {
        if (cancelled) {
          URL.revokeObjectURL(blob);
          return;
        }
        standaloneCache.set(path, blob);
        if (standaloneCache.size > 120) {
          const oldest = standaloneCache.keys().next().value;
          if (oldest) {
            const old = standaloneCache.get(oldest);
            if (old) URL.revokeObjectURL(old);
            standaloneCache.delete(oldest);
          }
        }
        setUrl(blob);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [path]);

  return url ? (
    <img src={url} alt="" draggable={false} className="filmstrip-img" />
  ) : (
    <span className="filmstrip-ext">{ext}</span>
  );
}

export function FilmstripBar({
  siblings,
  currentIndex,
  libraryByPath,
  onSelectIndex,
}: FilmstripBarProps) {
  const activeRef = useRef<HTMLButtonElement | null>(null);

  const slice = useMemo(() => {
    if (siblings.length <= 1) return [];
    const start = Math.max(0, currentIndex - WINDOW_RADIUS);
    const end = Math.min(siblings.length, currentIndex + WINDOW_RADIUS + 1);
    const out: Array<{ index: number; path: string; item: MediaItem | undefined }> = [];
    for (let i = start; i < end; i++) {
      const p = siblings[i];
      out.push({ index: i, path: p, item: libraryByPath.get(p) });
    }
    return out;
  }, [siblings, currentIndex, libraryByPath]);

  useEffect(() => {
    activeRef.current?.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" });
  }, [currentIndex]);

  if (slice.length === 0) return null;

  return (
    <div
      className="filmstrip-bar"
      role="tablist"
      aria-label="Image filmstrip"
      onPointerDown={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
    >
      <div className="filmstrip-track">
        {slice.map(({ index, path, item }) => {
          const active = index === currentIndex;
          return (
            <button
              key={path}
              ref={active ? activeRef : undefined}
              type="button"
              role="tab"
              aria-selected={active}
              className={cn("filmstrip-thumb", active && "filmstrip-thumb--active")}
              onClick={() => onSelectIndex(index)}
              title={item?.fileName ?? path.split(/[/\\]/).pop()}
            >
              {item ? <ThumbnailImage item={item} className="filmstrip-img-inner" /> : <StandaloneThumb path={path} />}
            </button>
          );
        })}
      </div>
    </div>
  );
}
