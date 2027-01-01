import { useCallback, useEffect, useRef, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import {
  ArrowLeftIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ExitFullscreenIcon,
  FitHeightIcon,
  FitScreenIcon,
  FitWidthIcon,
  FlipHorizontalIcon,
  FlipVerticalIcon,
  FolderOpenIcon,
  FullscreenIcon,
  HeartFilledIcon,
  HeartIcon,
  InfoIcon,
  RotateLeftIcon,
  RotateRightIcon,
  WarningIcon,
  ZoomInIcon,
  ZoomOutIcon,
} from "@/components/Icons";
import { Tooltip } from "@/components/Tooltip";
import { MetadataPanel } from "@/features/metadata/MetadataPanel";
import {
  decodeImageToBlobUrl,
  getImageHistogram,
  inspectImage,
  isTauriEnvironment,
} from "@/services/tauriClient";
import { useAppStore } from "@/stores/appStore";
import { HistogramData, ImageInspection } from "@/types";
import { cn } from "@/utils/cn";

type FitMode = "fit" | "width" | "height" | "actual" | "free";

const MIN_ZOOM = 0.05;
const MAX_ZOOM = 16;

function fileNameFromPath(path: string): string {
  const parts = path.split(/[/\\]/);
  return parts[parts.length - 1] || path;
}

export function ImageViewer() {
  const {
    viewerPath,
    viewerSiblings,
    closeImageViewer,
    navigateViewer,
    libraryItems,
    toggleFavorite,
    revealItemInExplorer,
  } = useAppStore();

  const libraryItem = viewerPath ? libraryItems.find((i) => i.path === viewerPath) ?? null : null;

  const stageRef = useRef<HTMLDivElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);

  const [inspection, setInspection] = useState<ImageInspection | null>(null);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number } | null>(null);

  const [showInfo, setShowInfo] = useState(false);
  const [histogram, setHistogram] = useState<HistogramData | null>(null);
  const [histogramLoading, setHistogramLoading] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const [fitMode, setFitMode] = useState<FitMode>("fit");
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [rotation, setRotation] = useState(0);
  const [flipX, setFlipX] = useState(false);
  const [flipY, setFlipY] = useState(false);
  const [isPanning, setIsPanning] = useState(false);
  const panStartRef = useRef<{ x: number; y: number; px: number; py: number } | null>(null);
  const activeBlobRef = useRef<string | null>(null);

  const currentIndex = viewerPath ? viewerSiblings.indexOf(viewerPath) : -1;
  const hasPrev = currentIndex > 0;
  const hasNext = currentIndex >= 0 && currentIndex < viewerSiblings.length - 1;

  // Cleanup blob URL helper
  const revokeActiveBlob = useCallback(() => {
    if (activeBlobRef.current) {
      URL.revokeObjectURL(activeBlobRef.current);
      activeBlobRef.current = null;
    }
  }, []);

  // Load metadata + decoded preview whenever viewerPath changes
  useEffect(() => {
    if (!viewerPath) return;
    let cancelled = false;

    setLoading(true);
    setError(null);
    setInspection(null);
    setHistogram(null);
    setNaturalSize(null);
    setRotation(0);
    setFlipX(false);
    setFlipY(false);
    setPan({ x: 0, y: 0 });
    setFitMode("fit");
    revokeActiveBlob();
    setImageUrl(null);

    (async () => {
      try {
        const info = await inspectImage(viewerPath);
        if (cancelled) return;
        setInspection(info);

        if (info.decodeError) {
          setError(info.decodeError);
          setLoading(false);
          return;
        }

        const blobUrl = await decodeImageToBlobUrl(
          viewerPath,
          info.exif.orientation,
          4096
        );
        if (cancelled) {
          URL.revokeObjectURL(blobUrl);
          return;
        }
        activeBlobRef.current = blobUrl;
        setImageUrl(blobUrl);
        setLoading(false);
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : String(err));
        setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [viewerPath, revokeActiveBlob]);

  useEffect(() => {
    return () => {
      revokeActiveBlob();
    };
  }, [revokeActiveBlob]);

  // Lazy-load histogram only when inspector panel is opened
  useEffect(() => {
    if (!showInfo || !viewerPath || !inspection || inspection.decodeError || histogram) return;
    let cancelled = false;
    setHistogramLoading(true);

    getImageHistogram(viewerPath, inspection.exif.orientation)
      .then((data) => {
        if (!cancelled) {
          setHistogram(data);
          setHistogramLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) setHistogramLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [showInfo, viewerPath, inspection, histogram]);

  const computeFitScale = useCallback(
    (mode: FitMode, rot: number): number => {
      const stage = stageRef.current;
      if (!stage || !naturalSize) return 1;
      const padding = 36;
      const stageW = Math.max(stage.clientWidth - padding * 2, 100);
      const stageH = Math.max(stage.clientHeight - padding * 2, 100);
      const isSwapped = Math.abs(rot % 180) === 90;
      const imgW = isSwapped ? naturalSize.h : naturalSize.w;
      const imgH = isSwapped ? naturalSize.w : naturalSize.h;

      switch (mode) {
        case "width":
          return Math.min(stageW / imgW, MAX_ZOOM);
        case "height":
          return Math.min(stageH / imgH, MAX_ZOOM);
        case "actual":
          return 1;
        case "fit":
        default:
          return Math.min(stageW / imgW, stageH / imgH, 1);
      }
    },
    [naturalSize]
  );

  // Re-apply fit when image loads, window resizes, info drawer toggles, or rotation changes
  useEffect(() => {
    if (!naturalSize || fitMode === "free") return;
    const apply = () => {
      setZoom(computeFitScale(fitMode, rotation));
      setPan({ x: 0, y: 0 });
    };
    apply();

    const stage = stageRef.current;
    if (!stage) return;
    const observer = new ResizeObserver(apply);
    observer.observe(stage);
    return () => observer.disconnect();
  }, [naturalSize, fitMode, rotation, showInfo, isFullscreen, computeFitScale]);

  const setZoomClamped = useCallback((nextZoom: number) => {
    const clamped = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, nextZoom));
    setFitMode("free");
    setZoom(clamped);
  }, []);

  const zoomBy = useCallback(
    (factor: number) => {
      setZoomClamped(zoom * factor);
    },
    [zoom, setZoomClamped]
  );

  const toggleFullscreen = useCallback(async () => {
    const next = !isFullscreen;
    setIsFullscreen(next);
    if (isTauriEnvironment()) {
      try {
        await getCurrentWindow().setFullscreen(next);
      } catch {
        // Fallback to in-window fullscreen state
      }
    }
  }, [isFullscreen]);

  // Restore windowed mode when closing viewer
  const handleClose = useCallback(async () => {
    if (isFullscreen && isTauriEnvironment()) {
      try {
        await getCurrentWindow().setFullscreen(false);
      } catch {
        // ignore
      }
    }
    setIsFullscreen(false);
    closeImageViewer();
  }, [isFullscreen, closeImageViewer]);

  // Viewer keyboard shortcuts
  useEffect(() => {
    if (!viewerPath) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) {
        return;
      }

      switch (event.key) {
        case "Escape":
          event.preventDefault();
          if (isFullscreen) {
            toggleFullscreen();
          } else {
            handleClose();
          }
          break;
        case "ArrowLeft":
          event.preventDefault();
          if (hasPrev) navigateViewer(-1);
          break;
        case "ArrowRight":
          event.preventDefault();
          if (hasNext) navigateViewer(1);
          break;
        case "+":
        case "=":
          event.preventDefault();
          zoomBy(1.25);
          break;
        case "-":
          event.preventDefault();
          zoomBy(0.8);
          break;
        case "0":
          event.preventDefault();
          setFitMode("fit");
          setPan({ x: 0, y: 0 });
          break;
        case "1":
          event.preventDefault();
          setFitMode("actual");
          setPan({ x: 0, y: 0 });
          break;
        case "r":
        case "R":
          event.preventDefault();
          setRotation((prev) => prev + (event.shiftKey ? -90 : 90));
          break;
        case "h":
        case "H":
          event.preventDefault();
          setFlipX((prev) => !prev);
          break;
        case "v":
        case "V":
          event.preventDefault();
          setFlipY((prev) => !prev);
          break;
        case "f":
        case "F":
          event.preventDefault();
          toggleFullscreen();
          break;
        case "i":
        case "I":
          event.preventDefault();
          setShowInfo((prev) => !prev);
          break;
        case "l":
        case "L":
          if (libraryItem) {
            event.preventDefault();
            void toggleFavorite(libraryItem);
          }
          break;
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    viewerPath,
    isFullscreen,
    hasPrev,
    hasNext,
    navigateViewer,
    zoomBy,
    toggleFullscreen,
    handleClose,
    libraryItem,
    toggleFavorite,
  ]);

  const handleWheel = (event: React.WheelEvent<HTMLDivElement>) => {
    if (!naturalSize) return;
    event.preventDefault();

    const stage = stageRef.current;
    if (!stage) return;
    const rect = stage.getBoundingClientRect();
    const cursorX = event.clientX - (rect.left + rect.width / 2);
    const cursorY = event.clientY - (rect.top + rect.height / 2);

    const factor = event.deltaY < 0 ? 1.15 : 1 / 1.15;
    const nextZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, zoom * factor));
    const ratio = nextZoom / zoom;

    setFitMode("free");
    setPan((prev) => ({
      x: cursorX - (cursorX - prev.x) * ratio,
      y: cursorY - (cursorY - prev.y) * ratio,
    }));
    setZoom(nextZoom);
  };

  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || !naturalSize) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    setIsPanning(true);
    panStartRef.current = {
      x: event.clientX,
      y: event.clientY,
      px: pan.x,
      py: pan.y,
    };
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!isPanning || !panStartRef.current) return;
    const dx = event.clientX - panStartRef.current.x;
    const dy = event.clientY - panStartRef.current.y;
    setPan({ x: panStartRef.current.px + dx, y: panStartRef.current.py + dy });
  };

  const handlePointerUp = () => {
    setIsPanning(false);
    panStartRef.current = null;
  };

  const handleDoubleClick = () => {
    if (!naturalSize) return;
    if (fitMode === "fit") {
      setFitMode("actual");
      setPan({ x: 0, y: 0 });
    } else {
      setFitMode("fit");
      setPan({ x: 0, y: 0 });
    }
  };

  if (!viewerPath) return null;

  const transform = `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom}) rotate(${rotation}deg) scaleX(${flipX ? -1 : 1}) scaleY(${flipY ? -1 : 1})`;
  const displayName = inspection?.file.fileName ?? fileNameFromPath(viewerPath);

  return (
    <div
      className={cn("viewer-overlay", isFullscreen && "viewer-overlay--fullscreen")}
      role="dialog"
      aria-label={`Image viewer: ${displayName}`}
    >
      <div className="viewer-topbar">
        <div className="viewer-topbar-left">
          <Tooltip label="Back to library (Esc)">
            <button type="button" className="icon-btn" onClick={handleClose} aria-label="Close viewer">
              <ArrowLeftIcon size={17} />
            </button>
          </Tooltip>
          <span className="viewer-filename" title={viewerPath}>
            {displayName}
          </span>
          {inspection && (
            <span className="viewer-badge">{inspection.format.descriptor.label}</span>
          )}
          {inspection?.format.extensionMismatch && (
            <span className="viewer-badge viewer-badge--warn" title="File content differs from extension">
              <WarningIcon size={13} />
              <span>Mismatch</span>
            </span>
          )}
        </div>

        <div className="viewer-topbar-right">
          {viewerSiblings.length > 0 && currentIndex >= 0 && (
            <span className="viewer-counter">
              {currentIndex + 1} / {viewerSiblings.length}
            </span>
          )}
          {libraryItem && (
            <Tooltip label={libraryItem.isFavorite ? "Remove from favorites (L)" : "Favorite (L)"}>
              <button
                type="button"
                className="icon-btn"
                style={libraryItem.isFavorite ? { color: "#e25555" } : undefined}
                onClick={() => void toggleFavorite(libraryItem)}
                aria-label="Toggle favorite"
                aria-pressed={libraryItem.isFavorite}
              >
                {libraryItem.isFavorite ? <HeartFilledIcon size={17} /> : <HeartIcon size={17} />}
              </button>
            </Tooltip>
          )}
          <Tooltip label="Reveal in Explorer">
            <button
              type="button"
              className="icon-btn"
              onClick={() => void revealItemInExplorer(viewerPath)}
              aria-label="Reveal file in Explorer"
            >
              <FolderOpenIcon size={17} />
            </button>
          </Tooltip>
          <Tooltip label="Image info & histogram (I)">
            <button
              type="button"
              className={cn("icon-btn", showInfo && "icon-btn--active")}
              onClick={() => setShowInfo((prev) => !prev)}
              aria-label="Toggle metadata panel"
              aria-pressed={showInfo}
            >
              <InfoIcon size={17} />
            </button>
          </Tooltip>
          <Tooltip label={isFullscreen ? "Exit fullscreen (F)" : "Fullscreen (F)"}>
            <button
              type="button"
              className="icon-btn"
              onClick={toggleFullscreen}
              aria-label="Toggle fullscreen"
            >
              {isFullscreen ? <ExitFullscreenIcon size={17} /> : <FullscreenIcon size={17} />}
            </button>
          </Tooltip>
        </div>
      </div>

      <div className="viewer-body">
        <div
          ref={stageRef}
          className={cn(
            "viewer-stage",
            Boolean(imageUrl) && !isPanning && "viewer-stage--pannable",
            isPanning && "viewer-stage--panning"
          )}
          onWheel={handleWheel}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onDoubleClick={handleDoubleClick}
        >
          {viewerSiblings.length > 1 && (
            <>
              <button
                type="button"
                className="viewer-nav-btn viewer-nav-btn--prev"
                onClick={(e) => {
                  e.stopPropagation();
                  navigateViewer(-1);
                }}
                onPointerDown={(e) => e.stopPropagation()}
                disabled={!hasPrev}
                aria-label="Previous image"
              >
                <ChevronLeftIcon size={20} />
              </button>
              <button
                type="button"
                className="viewer-nav-btn viewer-nav-btn--next"
                onClick={(e) => {
                  e.stopPropagation();
                  navigateViewer(1);
                }}
                onPointerDown={(e) => e.stopPropagation()}
                disabled={!hasNext}
                aria-label="Next image"
              >
                <ChevronRightIcon size={20} />
              </button>
            </>
          )}

          {loading && (
            <div className="viewer-status">
              <div className="viewer-spinner" />
              <div className="viewer-status-title">Decoding image…</div>
            </div>
          )}

          {!loading && error && (
            <div className="viewer-status">
              <WarningIcon size={24} />
              <div className="viewer-status-title">Cannot display this image</div>
              <div className="viewer-status-desc">{error}</div>
            </div>
          )}

          {!loading && !error && imageUrl && (
            <img
              ref={imgRef}
              src={imageUrl}
              alt={displayName}
              draggable={false}
              className={cn(
                "viewer-image",
                !isPanning && "viewer-image--smooth",
                inspection?.image?.hasAlpha && "viewer-image--alpha"
              )}
              style={{ transform }}
              onLoad={(event) => {
                const img = event.currentTarget;
                setNaturalSize({ w: img.naturalWidth, h: img.naturalHeight });
              }}
            />
          )}

          {!loading && !error && imageUrl && (
            <div
              className="viewer-controls"
              onPointerDown={(e) => e.stopPropagation()}
              onDoubleClick={(e) => e.stopPropagation()}
            >
              <Tooltip label="Zoom out (-)">
                <button
                  type="button"
                  className="viewer-ctrl-btn"
                  onClick={() => zoomBy(0.8)}
                  aria-label="Zoom out"
                >
                  <ZoomOutIcon size={16} />
                </button>
              </Tooltip>

              <button
                type="button"
                className="viewer-ctrl-btn viewer-zoom-readout"
                onClick={() => {
                  setFitMode("fit");
                  setPan({ x: 0, y: 0 });
                }}
                aria-label="Reset zoom to fit"
              >
                {Math.round(zoom * 100)}%
              </button>

              <Tooltip label="Zoom in (+)">
                <button
                  type="button"
                  className="viewer-ctrl-btn"
                  onClick={() => zoomBy(1.25)}
                  aria-label="Zoom in"
                >
                  <ZoomInIcon size={16} />
                </button>
              </Tooltip>

              <div className="viewer-ctrl-divider" />

              <Tooltip label="Fit window (0)">
                <button
                  type="button"
                  className={cn("viewer-ctrl-btn", fitMode === "fit" && "viewer-ctrl-btn--active")}
                  onClick={() => {
                    setFitMode("fit");
                    setPan({ x: 0, y: 0 });
                  }}
                  aria-label="Fit to window"
                >
                  <FitScreenIcon size={16} />
                </button>
              </Tooltip>

              <Tooltip label="Fit width">
                <button
                  type="button"
                  className={cn("viewer-ctrl-btn", fitMode === "width" && "viewer-ctrl-btn--active")}
                  onClick={() => {
                    setFitMode("width");
                    setPan({ x: 0, y: 0 });
                  }}
                  aria-label="Fit to width"
                >
                  <FitWidthIcon size={16} />
                </button>
              </Tooltip>

              <Tooltip label="Fit height">
                <button
                  type="button"
                  className={cn("viewer-ctrl-btn", fitMode === "height" && "viewer-ctrl-btn--active")}
                  onClick={() => {
                    setFitMode("height");
                    setPan({ x: 0, y: 0 });
                  }}
                  aria-label="Fit to height"
                >
                  <FitHeightIcon size={16} />
                </button>
              </Tooltip>

              <Tooltip label="Actual size (1)">
                <button
                  type="button"
                  className={cn("viewer-ctrl-btn", fitMode === "actual" && "viewer-ctrl-btn--active")}
                  onClick={() => {
                    setFitMode("actual");
                    setPan({ x: 0, y: 0 });
                  }}
                  aria-label="Actual size 100%"
                >
                  1:1
                </button>
              </Tooltip>

              <div className="viewer-ctrl-divider" />

              <Tooltip label="Rotate left (Shift+R)">
                <button
                  type="button"
                  className="viewer-ctrl-btn"
                  onClick={() => setRotation((prev) => prev - 90)}
                  aria-label="Rotate left"
                >
                  <RotateLeftIcon size={16} />
                </button>
              </Tooltip>

              <Tooltip label="Rotate right (R)">
                <button
                  type="button"
                  className="viewer-ctrl-btn"
                  onClick={() => setRotation((prev) => prev + 90)}
                  aria-label="Rotate right"
                >
                  <RotateRightIcon size={16} />
                </button>
              </Tooltip>

              <Tooltip label="Flip horizontal (H)">
                <button
                  type="button"
                  className={cn("viewer-ctrl-btn", flipX && "viewer-ctrl-btn--active")}
                  onClick={() => setFlipX((prev) => !prev)}
                  aria-label="Flip horizontal"
                >
                  <FlipHorizontalIcon size={16} />
                </button>
              </Tooltip>

              <Tooltip label="Flip vertical (V)">
                <button
                  type="button"
                  className={cn("viewer-ctrl-btn", flipY && "viewer-ctrl-btn--active")}
                  onClick={() => setFlipY((prev) => !prev)}
                  aria-label="Flip vertical"
                >
                  <FlipVerticalIcon size={16} />
                </button>
              </Tooltip>
            </div>
          )}
        </div>

        {showInfo && (
          <MetadataPanel
            inspection={inspection}
            histogram={histogram}
            histogramLoading={histogramLoading}
          />
        )}
      </div>
    </div>
  );
}
