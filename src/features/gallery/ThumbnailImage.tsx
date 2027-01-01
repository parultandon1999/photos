import { useEffect, useRef, useState } from "react";
import { fetchThumbnailBlobUrl } from "@/services/tauriClient";
import { MediaItem } from "@/types";
import { cn } from "@/utils/cn";

// Bounded in-memory LRU cache of decoded thumbnail blob URLs to prevent memory leaks.
const MAX_CACHED_THUMBS = 400;
const thumbUrlCache = new Map<string, string>();
const inflightRequests = new Map<string, Promise<string>>();

function getCachedUrl(key: string): string | undefined {
  const existing = thumbUrlCache.get(key);
  if (!existing) return undefined;
  // Refresh LRU recency
  thumbUrlCache.delete(key);
  thumbUrlCache.set(key, existing);
  return existing;
}

function putCachedUrl(key: string, url: string) {
  if (thumbUrlCache.has(key)) {
    thumbUrlCache.delete(key);
  }
  thumbUrlCache.set(key, url);
  if (thumbUrlCache.size > MAX_CACHED_THUMBS) {
    const oldestKey = thumbUrlCache.keys().next().value;
    if (oldestKey !== undefined) {
      const oldUrl = thumbUrlCache.get(oldestKey);
      if (oldUrl) URL.revokeObjectURL(oldUrl);
      thumbUrlCache.delete(oldestKey);
    }
  }
}

export function clearMemoryThumbnailCache() {
  for (const url of thumbUrlCache.values()) {
    URL.revokeObjectURL(url);
  }
  thumbUrlCache.clear();
  inflightRequests.clear();
}

function loadThumbnail(item: MediaItem): Promise<string> {
  const cacheKey = item.thumbKey ?? String(item.id);
  const cached = getCachedUrl(cacheKey);
  if (cached) return Promise.resolve(cached);

  const pending = inflightRequests.get(cacheKey);
  if (pending) return pending;

  const request = fetchThumbnailBlobUrl(item.id, item.hasAlpha)
    .then((url) => {
      putCachedUrl(cacheKey, url);
      return url;
    })
    .finally(() => {
      inflightRequests.delete(cacheKey);
    });

  inflightRequests.set(cacheKey, request);
  return request;
}

interface ThumbnailImageProps {
  item: MediaItem;
  className?: string;
}

export function ThumbnailImage({ item, className }: ThumbnailImageProps) {
  const cacheKey = item.thumbKey ?? String(item.id);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [url, setUrl] = useState<string | null>(() => getCachedUrl(cacheKey) ?? null);
  const [failed, setFailed] = useState(item.supportStatus !== "supported");
  const [loaded, setLoaded] = useState(() => Boolean(getCachedUrl(cacheKey)));

  useEffect(() => {
    const cached = getCachedUrl(cacheKey);
    if (cached) {
      setUrl(cached);
      setLoaded(true);
      setFailed(false);
      return;
    }

    if (item.supportStatus !== "supported") {
      setFailed(true);
      return;
    }

    setUrl(null);
    setLoaded(false);
    setFailed(false);

    const el = containerRef.current;
    if (!el) return;

    let cancelled = false;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        observer.disconnect();

        loadThumbnail(item)
          .then((resolved) => {
            if (!cancelled) setUrl(resolved);
          })
          .catch(() => {
            if (!cancelled) setFailed(true);
          });
      },
      { rootMargin: "320px 0px" }
    );

    observer.observe(el);
    return () => {
      cancelled = true;
      observer.disconnect();
    };
  }, [cacheKey, item]);

  return (
    <div ref={containerRef} style={{ position: "relative", width: "100%", height: "100%" }}>
      {url && !failed && (
        <img
          src={url}
          alt={item.fileName}
          draggable={false}
          className={cn("photo-tile-img", loaded && "photo-tile-img--loaded", className)}
          onLoad={() => setLoaded(true)}
          onError={() => setFailed(true)}
        />
      )}
      {failed && (
        <div className="photo-tile-placeholder">
          <span className="photo-tile-fallback-ext">.{item.extension || "?"}</span>
        </div>
      )}
    </div>
  );
}
