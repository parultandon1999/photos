import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { convertFileSrc } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import {
  ArrowLeftIcon,
  CameraFrameIcon,
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CompareIcon,
  CopyIcon,
  EditIcon,
  ExitFullscreenIcon,
  ExternalEditIcon,
  FilmstripIcon,
  FitHeightIcon,
  FitScreenIcon,
  FitWidthIcon,
  FlipHorizontalIcon,
  FlipVerticalIcon,
  FolderOpenIcon,
  FullscreenIcon,
  GridIcon,
  HeartFilledIcon,
  HeartIcon,
  InfoIcon,
  MoreDotsIcon,
  PauseIcon,
  PlayIcon,
  PopoutIcon,
  PrintIcon,
  RotateLeftIcon,
  RotateRightIcon,
  SlidersIcon,
  TextScanIcon,
  TrashIcon,
  WallpaperIcon,
  WarningIcon,
  ZoomInIcon,
  ZoomOutIcon,
} from "@/components/Icons";
import { Tooltip } from "@/components/Tooltip";
import { CompareOverlay } from "@/features/comparison/CompareOverlay";
import { ActiveCanvasTool, BrushOverlay } from "@/features/editor/BrushOverlay";
import { CropOverlay } from "@/features/editor/CropOverlay";
import { EditorPanel, StudioTab, computeRecipeCssFilter } from "@/features/editor/EditorPanel";
import { describeRecipeDiff, useEditHistory } from "@/features/editor/useEditHistory";
import { MetadataPanel } from "@/features/metadata/MetadataPanel";
import { FilmstripBar } from "@/features/viewer/FilmstripBar";
import {
  applyBackgroundRemove,
  applyBrushBlur,
  applyBrushErase,
  copyImageToClipboard,
  decodeImageToBlobUrl,
  detectMotionPhoto,
  extractOcrText,
  getImageHistogram,
  hasLamaModel,
  hasOptionalOnnxModel,
  inspectImage,
  isTauriEnvironment,
  loadEditRecipe,
  openInExternalEditor,
  openPopoutWindow,
  pickExportPath,
  printImage,
  readAnimatedMediaBlobUrl,
  readMotionPhotoBlobUrl,
  renameFileByPath,
  resetEditRecipe,
  saveBinaryFile,
  saveEditRecipe,
  setAsWallpaper,
  trashFileByPath,
} from "@/services/tauriClient";
import { useAppStore } from "@/stores/appStore";
import {
  BgRemoveOptions,
  DEFAULT_EDIT_RECIPE,
  DEFAULT_SHORTCUTS,
  EditRecipe,
  HistogramData,
  ImageInspection,
  MotionPhotoInfo,
  OcrResult,
} from "@/types";
import { cn } from "@/utils/cn";
import { formatBytes } from "@/utils/formatters";

type FitMode = "fit" | "width" | "height" | "actual" | "free";

const HARD_MIN_ZOOM = 0.05;
const MAX_ZOOM = 16;

function fileNameFromPath(path: string): string {
  const parts = path.split(/[/\\]/);
  return parts[parts.length - 1] || path;
}

function matchesShortcut(event: KeyboardEvent, binding: string | undefined): boolean {
  if (!binding) return false;
  // Never hijack browser/system shortcuts like Ctrl+R, Ctrl+F, Ctrl+I, Alt+...
  if (event.ctrlKey || event.metaKey || event.altKey) return false;
  if (binding === " ") return event.key === " ";
  if (binding.startsWith("Arrow")) return event.key === binding;
  return event.key.toLowerCase() === binding.toLowerCase();
}

export function ImageViewer({
  isPopout = false,
  onOpenGallery,
}: {
  isPopout?: boolean;
  onOpenGallery?: () => void;
} = {}) {
  const {
    viewerPath,
    viewerSiblings,
    closeImageViewer,
    navigateViewer,
    goToViewerIndex,
    removeViewerSibling,
    replaceViewerSibling,
    refreshLibrary,
    libraryItems,
    toggleFavorite,
    revealItemInExplorer,
    settings,
    showToast,
  } = useAppStore();

  const libraryItem = viewerPath ? libraryItems.find((i) => i.path === viewerPath) ?? null : null;
  const shortcuts = settings.shortcuts ?? DEFAULT_SHORTCUTS;

  const stageRef = useRef<HTMLDivElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const [inspection, setInspection] = useState<ImageInspection | null>(null);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [motionInfo, setMotionInfo] = useState<MotionPhotoInfo | null>(null);
  const [motionVideoUrl, setMotionVideoUrl] = useState<string | null>(null);
  const [playingMotion, setPlayingMotion] = useState(false);
  const [externalMenuOpen, setExternalMenuOpen] = useState(false);
  const [openWithOpen, setOpenWithOpen] = useState(false);
  const [renameOpen, setRenameOpen] = useState(false);
  const [renameValue, setRenameValue] = useState("");
  const actionsMenuRef = useRef<HTMLDivElement | null>(null);
  const openWithRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!externalMenuOpen && !openWithOpen) return;
    const onDown = (e: MouseEvent) => {
      if (externalMenuOpen && actionsMenuRef.current && !actionsMenuRef.current.contains(e.target as Node)) {
        setExternalMenuOpen(false);
      }
      if (openWithOpen && openWithRef.current && !openWithRef.current.contains(e.target as Node)) {
        setOpenWithOpen(false);
      }
    };
    window.addEventListener("mousedown", onDown);
    return () => window.removeEventListener("mousedown", onDown);
  }, [externalMenuOpen, openWithOpen]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number } | null>(null);

  const [showInfo, setShowInfo] = useState(false);
  const [showEditor, setShowEditor] = useState(false);
  const [cropMode, setCropMode] = useState(false);
  const [cropImageRect, setCropImageRect] = useState({ left: 0, top: 0, width: 0, height: 0 });
  const [showFilmstrip, setShowFilmstrip] = useState(true);
  const [compareOpen, setCompareOpen] = useState(false);
  const [slideshowActive, setSlideshowActive] = useState(false);
  const [ocrResult, setOcrResult] = useState<OcrResult | null>(null);
  const [ocrLoading, setOcrLoading] = useState(false);

  // Pro Editing Studio state (unified undo/redo history tracks recipe, rotation, flips, cutouts, strokes & markups)
  const history = useEditHistory();
  const { recipe, editedPreviewUrl, strokes, markups } = history.current;
  const rotation = recipe.rotation;
  const flipX = recipe.flipH;
  const flipY = recipe.flipV;

  const [studioTab, setStudioTab] = useState<StudioTab>("adjust");
  const [brushTool, setBrushTool] = useState<ActiveCanvasTool | null>(null);
  const [brushSize, setBrushSize] = useState(26);
  const [markupColor, setMarkupColor] = useState("#ef4444");
  const [studioBusy, setStudioBusy] = useState(false);
  const [peekingOriginal, setPeekingOriginal] = useState(false);
  const [hudIdle, setHudIdle] = useState(false);
  const idleTimerRef = useRef<number | null>(null);

  const libraryByPath = useMemo(() => {
    const map = new Map<string, (typeof libraryItems)[number]>();
    for (const item of libraryItems) {
      map.set(item.path, item);
    }
    return map;
  }, [libraryItems]);

  const [histogram, setHistogram] = useState<HistogramData | null>(null);
  const [histogramLoading, setHistogramLoading] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const [fitMode, setFitMode] = useState<FitMode>("fit");
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [stageSize, setStageSize] = useState({ w: 0, h: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const [isWheelZooming, setIsWheelZooming] = useState(false);
  const zoomRef = useRef(1);
  const panRef = useRef({ x: 0, y: 0 });
  const fitModeRef = useRef<FitMode>("fit");
  const wheelEndTimerRef = useRef<number | null>(null);
  const panStartRef = useRef<{ x: number; y: number; px: number; py: number } | null>(null);
  const prefetchCacheRef = useRef<Map<string, { url: string; info: ImageInspection }>>(new Map());

  useEffect(() => {
    zoomRef.current = zoom;
  }, [zoom]);

  useEffect(() => {
    panRef.current = pan;
  }, [pan]);

  useEffect(() => {
    fitModeRef.current = fitMode;
  }, [fitMode]);

  useEffect(() => {
    return () => {
      if (wheelEndTimerRef.current !== null) window.clearTimeout(wheelEndTimerRef.current);
    };
  }, []);

  const currentIndex = viewerPath ? viewerSiblings.indexOf(viewerPath) : -1;
  const hasPrev = currentIndex > 0;
  const hasNext = currentIndex >= 0 && currentIndex < viewerSiblings.length - 1;

  const clearPrefetchCache = useCallback(() => {
    for (const entry of prefetchCacheRef.current.values()) {
      URL.revokeObjectURL(entry.url);
    }
    prefetchCacheRef.current.clear();
  }, []);

  const putPrefetchEntry = useCallback(
    (path: string, entry: { url: string; info: ImageInspection }) => {
      const cache = prefetchCacheRef.current;
      const existing = cache.get(path);
      if (existing) {
        if (existing.url !== entry.url) URL.revokeObjectURL(existing.url);
        cache.delete(path);
      }
      cache.set(path, entry);
      // Bounded 4-image cache keeps adjacent navigation instant without runaway RAM
      while (cache.size > 4) {
        const oldestKey = cache.keys().next().value;
        if (oldestKey === undefined) break;
        const old = cache.get(oldestKey);
        if (old) URL.revokeObjectURL(old.url);
        cache.delete(oldestKey);
      }
    },
    []
  );

  useEffect(() => {
    if (!viewerPath) {
      setSlideshowActive(false);
      setCompareOpen(false);
      clearPrefetchCache();
      return;
    }
    let cancelled = false;

    setError(null);
    setHistogram(null);
    setOcrResult(null);
    setOcrLoading(false);
    setCropMode(false);
    setBrushTool(null);
    setPeekingOriginal(false);
    setPlayingMotion(false);
    setMotionInfo(null);
    setExternalMenuOpen(false);
    setMotionVideoUrl((prev) => {
      if (prev && prev.startsWith("blob:")) URL.revokeObjectURL(prev);
      return null;
    });
    setNaturalSize(null);
    zoomRef.current = 1;
    panRef.current = { x: 0, y: 0 };
    fitModeRef.current = "fit";
    setPan({ x: 0, y: 0 });
    setFitMode("fit");
    history.resetHistory(DEFAULT_EDIT_RECIPE, "Original");

    const cached = prefetchCacheRef.current.get(viewerPath);
    if (cached) {
      setInspection(cached.info);
      setImageUrl(cached.url);
      setLoading(false);
      return;
    }

    setLoading(true);
    setInspection(null);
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

        // Videos stream directly from disk via Tauri asset protocol (range requests + instant seeking)
        if (info.isVideo) {
          const videoSrc = isTauriEnvironment() ? convertFileSrc(viewerPath) : viewerPath;
          setImageUrl(videoSrc);
          setLoading(false);
          return;
        }

        // Animated GIF / APNG play natively from raw original bytes in WebView2
        const blobUrl = info.isAnimated
          ? await readAnimatedMediaBlobUrl(viewerPath, info.format.descriptor.mimeType)
          : await decodeImageToBlobUrl(viewerPath, info.exif.orientation, 4096);
        if (cancelled) {
          URL.revokeObjectURL(blobUrl);
          return;
        }
        putPrefetchEntry(viewerPath, { url: blobUrl, info });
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
  }, [viewerPath, clearPrefetchCache, putPrefetchEntry]);

  // Prefetch next & previous sibling images silently in background
  useEffect(() => {
    if (!viewerPath || loading || viewerSiblings.length <= 1) return;
    const neighbors = [
      currentIndex + 1 < viewerSiblings.length ? viewerSiblings[currentIndex + 1] : null,
      currentIndex - 1 >= 0 ? viewerSiblings[currentIndex - 1] : null,
    ].filter((p): p is string => Boolean(p));

    let cancelled = false;
    for (const neighborPath of neighbors) {
      if (prefetchCacheRef.current.has(neighborPath)) continue;
      void (async () => {
        try {
          const info = await inspectImage(neighborPath);
          if (cancelled || info.decodeError || info.isVideo) return;
          const url = info.isAnimated
            ? await readAnimatedMediaBlobUrl(neighborPath, info.format.descriptor.mimeType)
            : await decodeImageToBlobUrl(neighborPath, info.exif.orientation, 4096);
          if (cancelled) {
            URL.revokeObjectURL(url);
            return;
          }
          putPrefetchEntry(neighborPath, { url, info });
        } catch {
          // Ignore prefetch failures silently
        }
      })();
    }

    return () => {
      cancelled = true;
    };
  }, [viewerPath, loading, currentIndex, viewerSiblings, putPrefetchEntry]);

  // Load persisted non-destructive edit recipe when opening a library item
  useEffect(() => {
    if (!libraryItem) return;
    let cancelled = false;
    loadEditRecipe(libraryItem.id)
      .then((saved) => {
        if (cancelled || !saved) return;
        history.hydrateInitialRecipe(saved);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [libraryItem]);

  // Slideshow timer loop (wraps smoothly back to the first image)
  useEffect(() => {
    if (!slideshowActive || !viewerPath || viewerSiblings.length <= 1 || compareOpen) return;
    const ms = Math.max(1, settings.slideshowIntervalSec || 4) * 1000;
    const timer = window.setInterval(() => {
      if (hasNext) {
        navigateViewer(1);
      } else {
        goToViewerIndex(0);
      }
    }, ms);
    return () => window.clearInterval(timer);
  }, [
    slideshowActive,
    viewerPath,
    viewerSiblings.length,
    settings.slideshowIntervalSec,
    compareOpen,
    hasNext,
    navigateViewer,
    goToViewerIndex,
  ]);

  useEffect(() => {
    return () => clearPrefetchCache();
  }, [clearPrefetchCache]);

  useEffect(() => {
    if (!(showInfo || showEditor) || !viewerPath || !inspection || inspection.decodeError || histogram) return;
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
  }, [showInfo, showEditor, viewerPath, inspection, histogram]);

  const straightenDeg = recipe.straighten || 0;
  const straightenRad = (Math.abs(straightenDeg) * Math.PI) / 180;
  const straightenScale =
    Math.abs(straightenDeg) > 0.05 && naturalSize && naturalSize.w > 0 && naturalSize.h > 0
      ? Math.max(
          Math.cos(straightenRad) + (naturalSize.h / naturalSize.w) * Math.sin(straightenRad),
          (naturalSize.w / naturalSize.h) * Math.sin(straightenRad) + Math.cos(straightenRad)
        )
      : 1;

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

  const getRenderedSize = useCallback(
    (scale: number, rot: number): { w: number; h: number } => {
      if (!naturalSize) return { w: 0, h: 0 };
      const isSwapped = Math.abs(rot % 180) === 90;
      const baseW = isSwapped ? naturalSize.h : naturalSize.w;
      const baseH = isSwapped ? naturalSize.w : naturalSize.h;
      const effScale = scale * straightenScale;
      if (Math.abs(straightenDeg) <= 0.05) {
        return { w: baseW * effScale, h: baseH * effScale };
      }
      const c = Math.cos(straightenRad);
      const s = Math.sin(straightenRad);
      return {
        w: effScale * (baseW * c + baseH * s),
        h: effScale * (baseW * s + baseH * c),
      };
    },
    [naturalSize, straightenDeg, straightenRad, straightenScale]
  );

  const clampPan = useCallback(
    (nextPan: { x: number; y: number }, scale: number, rot: number): { x: number; y: number } => {
      const stage = stageRef.current;
      if (!stage || !naturalSize) return { x: 0, y: 0 };
      const stageW = stage.clientWidth;
      const stageH = stage.clientHeight;
      const rendered = getRenderedSize(scale, rot);
      const maxX = Math.max(0, (rendered.w - stageW) / 2);
      const maxY = Math.max(0, (rendered.h - stageH) / 2);
      return {
        x: maxX === 0 ? 0 : Math.max(-maxX, Math.min(maxX, nextPan.x)),
        y: maxY === 0 ? 0 : Math.max(-maxY, Math.min(maxY, nextPan.y)),
      };
    },
    [naturalSize, getRenderedSize]
  );

  const applyView = useCallback(
    (nextMode: FitMode, nextZoom: number, nextPan: { x: number; y: number }) => {
      fitModeRef.current = nextMode;
      zoomRef.current = nextZoom;
      panRef.current = nextPan;
      setFitMode(nextMode);
      setZoom(nextZoom);
      setPan(nextPan);
    },
    []
  );

  const isPannable = useMemo(() => {
    if (!imageUrl || !naturalSize || inspection?.isVideo || playingMotion) return false;
    if (stageSize.w <= 0 || stageSize.h <= 0) return false;
    const rendered = getRenderedSize(zoom, rotation);
    return rendered.w > stageSize.w + 1 || rendered.h > stageSize.h + 1;
  }, [imageUrl, naturalSize, inspection?.isVideo, playingMotion, stageSize, getRenderedSize, zoom, rotation]);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;

    const syncStage = () => {
      const w = stage.clientWidth;
      const h = stage.clientHeight;
      setStageSize((prev) => (prev.w === w && prev.h === h ? prev : { w, h }));

      if (!naturalSize) return;

      const mode = fitModeRef.current;
      if (mode !== "free") {
        const nextScale = computeFitScale(mode, rotation);
        applyView(mode, nextScale, { x: 0, y: 0 });
      } else {
        const minScale = Math.max(HARD_MIN_ZOOM, computeFitScale("fit", rotation));
        if (zoomRef.current < minScale - 0.001) {
          applyView("fit", minScale, { x: 0, y: 0 });
        } else {
          const clamped = clampPan(panRef.current, zoomRef.current, rotation);
          if (clamped.x !== panRef.current.x || clamped.y !== panRef.current.y) {
            panRef.current = clamped;
            setPan(clamped);
          }
        }
      }
    };

    syncStage();
    const observer = new ResizeObserver(syncStage);
    observer.observe(stage);
    return () => observer.disconnect();
  }, [
    naturalSize,
    fitMode,
    rotation,
    straightenScale,
    showInfo,
    showEditor,
    showFilmstrip,
    isFullscreen,
    computeFitScale,
    clampPan,
    applyView,
  ]);

  const zoomBy = useCallback(
    (factor: number) => {
      if (!naturalSize) return;
      const minScale = Math.max(HARD_MIN_ZOOM, computeFitScale("fit", rotation));
      const curZoom = zoomRef.current;
      const rawZoom = curZoom * factor;
      const nextZoom = Math.max(minScale, Math.min(MAX_ZOOM, rawZoom));
      if (nextZoom <= minScale * 1.01) {
        applyView("fit", minScale, { x: 0, y: 0 });
        return;
      }
      const ratio = curZoom > 0 ? nextZoom / curZoom : 1;
      const scaledPan = {
        x: panRef.current.x * ratio,
        y: panRef.current.y * ratio,
      };
      const clampedPan = clampPan(scaledPan, nextZoom, rotation);
      applyView("free", nextZoom, clampedPan);
    },
    [naturalSize, rotation, computeFitScale, clampPan, applyView]
  );

  const toggleFullscreen = useCallback(async () => {
    const next = !isFullscreen;
    setIsFullscreen(next);
    if (isTauriEnvironment()) {
      try {
        await getCurrentWindow().setFullscreen(next);
      } catch {
        // Fallback
      }
    }
  }, [isFullscreen]);

  const handleClose = useCallback(async () => {
    setSlideshowActive(false);
    setCompareOpen(false);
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

  const updateRecipe = useCallback(
    (next: EditRecipe, customLabel?: string, customCoalesceKey?: string) => {
      const diff = describeRecipeDiff(history.current.recipe, next);
      history.commit(
        (prev) => ({ ...prev, recipe: { ...next } }),
        customLabel ?? diff.label,
        { coalesceKey: customCoalesceKey ?? diff.coalesceKey }
      );
    },
    [history]
  );

  const rotateBy = useCallback(
    (delta: number) => {
      const nextRot = history.current.recipe.rotation + delta;
      const deg = ((nextRot % 360) + 360) % 360;
      history.commit(
        (prev) => ({ ...prev, recipe: { ...prev.recipe, rotation: nextRot } }),
        `Rotate ${deg}°`
      );
    },
    [history]
  );

  const toggleFlipH = useCallback(() => {
    const nextVal = !history.current.recipe.flipH;
    history.commit(
      (prev) => ({ ...prev, recipe: { ...prev.recipe, flipH: nextVal } }),
      nextVal ? "Flip Horizontal" : "Unflip Horizontal"
    );
  }, [history]);

  const toggleFlipV = useCallback(() => {
    const nextVal = !history.current.recipe.flipV;
    history.commit(
      (prev) => ({ ...prev, recipe: { ...prev.recipe, flipV: nextVal } }),
      nextVal ? "Flip Vertical" : "Unflip Vertical"
    );
  }, [history]);

  const handleUndo = useCallback(() => {
    const undone = history.undo();
    if (undone) showToast(`Undid: ${undone.label}`);
  }, [history, showToast]);

  const handleRedo = useCallback(() => {
    const redone = history.redo();
    if (redone) showToast(`Redid: ${redone.label}`);
  }, [history, showToast]);

  const handleJumpHistory = useCallback(
    (idx: number) => {
      const target = history.jumpTo(idx);
      if (target) showToast(`History: ${target.label}`);
    },
    [history, showToast]
  );

  const handleResetRecipe = useCallback(() => {
    history.commit(
      () => ({
        recipe: { ...DEFAULT_EDIT_RECIPE },
        editedPreviewUrl: null,
        strokes: [],
        markups: [],
      }),
      "Reset All"
    );
    if (libraryItem) {
      void resetEditRecipe(libraryItem.id).catch(() => {});
    }
    showToast("Reset all edits (Undo to restore)");
  }, [history, libraryItem, showToast]);

  const handleSaveRecipe = useCallback(() => {
    if (!libraryItem) return;
    saveEditRecipe(libraryItem.id, history.current.recipe)
      .then(() => showToast("Saved non-destructive adjustments"))
      .catch(() => showToast("Could not save adjustments"));
  }, [libraryItem, history, showToast]);

  const handleTrashCurrent = useCallback(async () => {
    if (!viewerPath) return;
    const name = fileNameFromPath(viewerPath);
    try {
      await trashFileByPath(viewerPath);
      showToast(`Moved ${name} to Recycle Bin`);
      removeViewerSibling(viewerPath);
      if (!isPopout) void refreshLibrary();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not delete file.");
    }
  }, [viewerPath, showToast, removeViewerSibling, isPopout, refreshLibrary]);

  const handleOpenRename = useCallback(() => {
    if (!viewerPath) return;
    setExternalMenuOpen(false);
    setRenameValue(fileNameFromPath(viewerPath));
    setRenameOpen(true);
  }, [viewerPath]);

  const handleSubmitRename = useCallback(
    async (nextRaw: string) => {
      if (!viewerPath) return;
      const trimmed = nextRaw.trim();
      setRenameOpen(false);
      if (!trimmed || trimmed === fileNameFromPath(viewerPath)) return;
      try {
        const updatedPath = await renameFileByPath(viewerPath, trimmed);
        replaceViewerSibling(viewerPath, updatedPath);
        showToast(`Renamed to ${fileNameFromPath(updatedPath)}`);
        if (!isPopout) void refreshLibrary();
      } catch (err) {
        showToast(err instanceof Error ? err.message : "Could not rename file.");
      }
    },
    [viewerPath, replaceViewerSibling, showToast, isPopout, refreshLibrary]
  );

  useEffect(() => {
    if (!viewerPath || compareOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const isTextField =
        target instanceof HTMLTextAreaElement ||
        (target instanceof HTMLInputElement && target.type !== "range" && target.type !== "checkbox");

      // Global Undo / Redo — works even while dragging or focusing a range slider!
      if (!isTextField && (event.ctrlKey || event.metaKey)) {
        const key = event.key.toLowerCase();
        if (key === "z" && !event.shiftKey) {
          if (history.canUndo) {
            event.preventDefault();
            handleUndo();
          }
          return;
        }
        if (key === "y" || (key === "z" && event.shiftKey)) {
          if (history.canRedo) {
            event.preventDefault();
            handleRedo();
          }
          return;
        }
      }

      if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) {
        return;
      }

      if (event.key === "Escape") {
        event.preventDefault();
        if (renameOpen) {
          setRenameOpen(false);
        } else if (slideshowActive) {
          setSlideshowActive(false);
        } else if (isFullscreen) {
          void toggleFullscreen();
        } else {
          void handleClose();
        }
        return;
      }

      if (event.key === "Delete") {
        event.preventDefault();
        void handleTrashCurrent();
        return;
      }

      if (event.key === "F2") {
        event.preventDefault();
        handleOpenRename();
        return;
      }

      if (matchesShortcut(event, shortcuts.prevImage)) {
        event.preventDefault();
        if (hasPrev) navigateViewer(-1);
      } else if (matchesShortcut(event, shortcuts.nextImage)) {
        event.preventDefault();
        if (hasNext) navigateViewer(1);
      } else if (event.key === "+" || matchesShortcut(event, shortcuts.zoomIn)) {
        event.preventDefault();
        zoomBy(1.25);
      } else if (matchesShortcut(event, shortcuts.zoomOut)) {
        event.preventDefault();
        zoomBy(0.8);
      } else if (matchesShortcut(event, shortcuts.fitWindow)) {
        event.preventDefault();
        setFitMode("fit");
        setPan({ x: 0, y: 0 });
      } else if (matchesShortcut(event, shortcuts.actualSize)) {
        event.preventDefault();
        setFitMode("actual");
        setPan({ x: 0, y: 0 });
      } else if (matchesShortcut(event, shortcuts.rotateRight)) {
        event.preventDefault();
        rotateBy(event.shiftKey ? -90 : 90);
      } else if (matchesShortcut(event, shortcuts.flipHorizontal)) {
        event.preventDefault();
        toggleFlipH();
      } else if (matchesShortcut(event, shortcuts.flipVertical)) {
        event.preventDefault();
        toggleFlipV();
      } else if (matchesShortcut(event, shortcuts.fullscreen)) {
        event.preventDefault();
        void toggleFullscreen();
      } else if (matchesShortcut(event, shortcuts.toggleInfo)) {
        event.preventDefault();
        setShowEditor(false);
        setShowInfo((prev) => !prev);
      } else if (matchesShortcut(event, shortcuts.toggleEditor)) {
        event.preventDefault();
        setShowInfo(false);
        setShowEditor((prev) => !prev);
      } else if (matchesShortcut(event, shortcuts.toggleFavorite) && libraryItem) {
        event.preventDefault();
        void toggleFavorite(libraryItem);
      } else if (matchesShortcut(event, shortcuts.toggleSlideshow)) {
        event.preventDefault();
        setSlideshowActive((prev) => !prev);
      } else if (event.key === "\\") {
        event.preventDefault();
        setPeekingOriginal((prev) => !prev);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    viewerPath,
    compareOpen,
    slideshowActive,
    isFullscreen,
    hasPrev,
    hasNext,
    navigateViewer,
    zoomBy,
    toggleFullscreen,
    handleClose,
    libraryItem,
    toggleFavorite,
    shortcuts,
    history.canUndo,
    history.canRedo,
    handleUndo,
    handleRedo,
    rotateBy,
    toggleFlipH,
    toggleFlipV,
    renameOpen,
    handleTrashCurrent,
    handleOpenRename,
  ]);

  // Native non-passive wheel listener so mouse wheel & trackpad pinch-zoom never leak to WebView2
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || !naturalSize || inspection?.isVideo || playingMotion) return;

    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const rect = stage.getBoundingClientRect();
      const cursorX = event.clientX - (rect.left + rect.width / 2);
      const cursorY = event.clientY - (rect.top + rect.height / 2);

      // Normalize delta across pixel / line / page modes
      const rawDelta =
        event.deltaMode === 1
          ? event.deltaY * 24
          : event.deltaMode === 2
            ? event.deltaY * 240
            : event.deltaY;
      if (rawDelta === 0) return;

      // Trackpad pinch emits ctrlKey: true with small pixel deltas; mouse wheels emit ~100-120px ticks
      const sensitivity = event.ctrlKey ? 0.006 : 0.0018;
      const factor = Math.min(1.4, Math.max(0.71, Math.exp(-rawDelta * sensitivity)));

      const minScale = Math.max(HARD_MIN_ZOOM, computeFitScale("fit", rotation));
      const curZoom = zoomRef.current;
      const nextZoom = Math.max(minScale, Math.min(MAX_ZOOM, curZoom * factor));

      setIsWheelZooming(true);
      if (wheelEndTimerRef.current !== null) window.clearTimeout(wheelEndTimerRef.current);
      wheelEndTimerRef.current = window.setTimeout(() => setIsWheelZooming(false), 160);

      if (rawDelta > 0 && nextZoom <= minScale * 1.008) {
        if (
          fitModeRef.current !== "fit" ||
          Math.abs(zoomRef.current - minScale) > 0.001 ||
          panRef.current.x !== 0 ||
          panRef.current.y !== 0
        ) {
          applyView("fit", minScale, { x: 0, y: 0 });
        }
        return;
      }

      const ratio = curZoom > 0 ? nextZoom / curZoom : 1;
      const rawPan = {
        x: cursorX - (cursorX - panRef.current.x) * ratio,
        y: cursorY - (cursorY - panRef.current.y) * ratio,
      };
      const clampedPan = clampPan(rawPan, nextZoom, rotation);
      applyView("free", nextZoom, clampedPan);
    };

    stage.addEventListener("wheel", onWheel, { passive: false });
    return () => stage.removeEventListener("wheel", onWheel);
  }, [naturalSize, inspection?.isVideo, playingMotion, rotation, computeFitScale, clampPan, applyView]);

  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || !naturalSize || !isPannable) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    setIsPanning(true);
    panStartRef.current = {
      x: event.clientX,
      y: event.clientY,
      px: panRef.current.x,
      py: panRef.current.y,
    };
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!isPanning || !panStartRef.current) return;
    const rawPan = {
      x: panStartRef.current.px + (event.clientX - panStartRef.current.x),
      y: panStartRef.current.py + (event.clientY - panStartRef.current.y),
    };
    const clamped = clampPan(rawPan, zoomRef.current, rotation);
    panRef.current = clamped;
    setPan(clamped);
  };

  const handlePointerUp = () => {
    setIsPanning(false);
    panStartRef.current = null;
  };

  const handleDoubleClick = (event: React.MouseEvent<HTMLDivElement>) => {
    if (!naturalSize || inspection?.isVideo || playingMotion) return;
    const stage = stageRef.current;
    if (!stage) return;
    const fitScale = Math.max(HARD_MIN_ZOOM, computeFitScale("fit", rotation));
    const isAtFit = fitModeRef.current === "fit" || zoomRef.current <= fitScale * 1.02;

    if (!isAtFit) {
      applyView("fit", fitScale, { x: 0, y: 0 });
      return;
    }

    const rect = stage.getBoundingClientRect();
    const cursorX = event.clientX - (rect.left + rect.width / 2);
    const cursorY = event.clientY - (rect.top + rect.height / 2);
    const targetZoom = fitScale < 0.85 ? 1 : Math.min(MAX_ZOOM, fitScale * 2);
    const ratio = zoomRef.current > 0 ? targetZoom / zoomRef.current : 1;
    const rawPan = {
      x: cursorX - (cursorX - panRef.current.x) * ratio,
      y: cursorY - (cursorY - panRef.current.y) * ratio,
    };
    const clamped = clampPan(rawPan, targetZoom, rotation);
    // Keep mode "free" so ResizeObserver preserves the cursor-anchored pan offset
    applyView("free", targetZoom, clamped);
  };

  const handleRunOcr = useCallback(() => {
    if (!viewerPath || inspection?.isVideo) return;
    setShowEditor(false);
    setShowInfo(true);
    setOcrLoading(true);
    extractOcrText(viewerPath)
      .then((res) => {
        setOcrResult(res);
        setOcrLoading(false);
        if (!res.text) {
          showToast("No text found in image");
        }
      })
      .catch((err) => {
        setOcrLoading(false);
        showToast(String(err));
      });
  }, [viewerPath, inspection?.isVideo, showToast]);

  // Auto-hide fullscreen HUD after 2.2s of pointer inactivity
  useEffect(() => {
    if (!isFullscreen) {
      setHudIdle(false);
      return;
    }
    const resetTimer = () => {
      setHudIdle(false);
      if (idleTimerRef.current !== null) window.clearTimeout(idleTimerRef.current);
      idleTimerRef.current = window.setTimeout(() => setHudIdle(true), 2200);
    };
    resetTimer();
    window.addEventListener("mousemove", resetTimer, { passive: true });
    return () => {
      if (idleTimerRef.current !== null) window.clearTimeout(idleTimerRef.current);
      window.removeEventListener("mousemove", resetTimer);
    };
  }, [isFullscreen]);

  // Measure rendered image rect cleanly inside stage when crop or brush overlay activates
  useEffect(() => {
    const needsRect = cropMode || Boolean(brushTool && showEditor);
    if (!needsRect || !stageRef.current || !imgRef.current) return;
    const measure = () => {
      const s = stageRef.current?.getBoundingClientRect();
      const i = imgRef.current?.getBoundingClientRect();
      if (!s || !i) return;
      setCropImageRect({
        left: i.left - s.left,
        top: i.top - s.top,
        width: i.width,
        height: i.height,
      });
    };
    measure();
    const id = window.setTimeout(measure, 160);
    window.addEventListener("resize", measure);
    return () => {
      window.clearTimeout(id);
      window.removeEventListener("resize", measure);
    };
  }, [cropMode, brushTool, zoom, pan, rotation, showEditor, naturalSize]);

  const handleRunBgRemove = useCallback(
    async (opts: BgRemoveOptions) => {
      if (!viewerPath) return;
      setStudioBusy(true);
      try {
        const usedAi = await hasOptionalOnnxModel().catch(() => false);
        const url = await applyBackgroundRemove(
          viewerPath,
          inspection?.exif.orientation ?? null,
          opts
        );
        history.commit(
          (prev) => ({ ...prev, editedPreviewUrl: url }),
          usedAi ? "AI Background Removal" : "Background Removal"
        );
        showToast(
          usedAi
            ? "Background removed offline with RMBG-1.4 AI"
            : "Background removed offline (edge-aware mode)"
        );
      } catch (err) {
        showToast(String(err));
      } finally {
        setStudioBusy(false);
      }
    },
    [viewerPath, inspection?.exif.orientation, showToast, history]
  );

  const handleRunBrushErase = useCallback(async () => {
    if (!viewerPath || strokes.length === 0) return;
    setStudioBusy(true);
    try {
      const usedLama = await hasLamaModel().catch(() => false);
      const url = await applyBrushErase(
        viewerPath,
        inspection?.exif.orientation ?? null,
        strokes
      );
      history.commit(
        (prev) => ({ ...prev, editedPreviewUrl: url, strokes: [] }),
        usedLama ? "LaMa AI Eraser" : "Magic Eraser"
      );
      showToast(
        usedLama
          ? "Erased painted object offline with LaMa AI"
          : "Erased painted region offline"
      );
    } catch (err) {
      showToast(String(err));
    } finally {
      setStudioBusy(false);
    }
  }, [viewerPath, inspection?.exif.orientation, strokes, showToast, history]);

  const handleRunBrushBlur = useCallback(async () => {
    if (!viewerPath || strokes.length === 0) return;
    setStudioBusy(true);
    try {
      const url = await applyBrushBlur(
        viewerPath,
        inspection?.exif.orientation ?? null,
        strokes,
        14
      );
      history.commit(
        (prev) => ({ ...prev, editedPreviewUrl: url, strokes: [] }),
        "Privacy Blur"
      );
      showToast("Applied privacy blur");
    } catch (err) {
      showToast(String(err));
    } finally {
      setStudioBusy(false);
    }
  }, [viewerPath, inspection?.exif.orientation, strokes, showToast, history]);

  const handleSaveMarkupPng = useCallback(async () => {
    const img = imgRef.current;
    if (!img || markups.length === 0) return;
    const canvas = document.createElement("canvas");
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(img, 0, 0);
    const w = canvas.width;
    const h = canvas.height;
    const scaleRatio = w / Math.max(cropImageRect.width, 1);

    for (const m of markups) {
      ctx.save();
      ctx.strokeStyle = m.color;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.lineWidth = (m.tool === "highlighter" ? m.size * 2.4 : m.size) * scaleRatio;
      ctx.globalAlpha = m.tool === "highlighter" ? 0.35 : 1;
      if (m.tool === "pen" || m.tool === "highlighter") {
        ctx.beginPath();
        m.points.forEach(([nx, ny], i) => {
          if (i === 0) ctx.moveTo(nx * w, ny * h);
          else ctx.lineTo(nx * w, ny * h);
        });
        ctx.stroke();
      } else if (m.tool === "rect" && m.points.length >= 2) {
        const [ax, ay] = m.points[0];
        const [bx, by] = m.points[m.points.length - 1];
        ctx.strokeRect(ax * w, ay * h, (bx - ax) * w, (by - ay) * h);
      } else if (m.tool === "arrow" && m.points.length >= 2) {
        const [ax, ay] = m.points[0];
        const [bx, by] = m.points[m.points.length - 1];
        const x1 = ax * w;
        const y1 = ay * h;
        const x2 = bx * w;
        const y2 = by * h;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
        const angle = Math.atan2(y2 - y1, x2 - x1);
        const head = Math.max(14, ctx.lineWidth * 3);
        ctx.beginPath();
        ctx.moveTo(x2, y2);
        ctx.lineTo(x2 - head * Math.cos(angle - Math.PI / 6), y2 - head * Math.sin(angle - Math.PI / 6));
        ctx.moveTo(x2, y2);
        ctx.lineTo(x2 - head * Math.cos(angle + Math.PI / 6), y2 - head * Math.sin(angle + Math.PI / 6));
        ctx.stroke();
      }
      ctx.restore();
    }

    canvas.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      history.commit(
        (prev) => ({ ...prev, editedPreviewUrl: url, markups: [] }),
        "Flatten Markup"
      );
      showToast("Markup flattened into preview");
    }, "image/png");
  }, [markups, cropImageRect.width, showToast, history]);

  // Detect Live Photo (paired .mov) or Android Motion Photo (embedded MP4)
  useEffect(() => {
    if (!viewerPath || !inspection || inspection.isVideo || inspection.decodeError) return;
    let cancelled = false;
    detectMotionPhoto(viewerPath)
      .then((info) => {
        if (!cancelled) setMotionInfo(info);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [viewerPath, inspection]);

  const handleToggleMotionPhoto = useCallback(async () => {
    if (!viewerPath || !motionInfo) return;
    if (playingMotion) {
      setPlayingMotion(false);
      return;
    }
    try {
      if (!motionVideoUrl) {
        const url =
          motionInfo.kind === "live_paired" && motionInfo.videoPath
            ? isTauriEnvironment()
              ? convertFileSrc(motionInfo.videoPath)
              : motionInfo.videoPath
            : await readMotionPhotoBlobUrl(viewerPath);
        setMotionVideoUrl(url);
      }
      setPlayingMotion(true);
    } catch (err) {
      showToast(String(err));
    }
  }, [viewerPath, motionInfo, playingMotion, motionVideoUrl, showToast]);

  const handleSaveVideoFrame = useCallback(async () => {
    const vid = videoRef.current;
    if (!vid || !viewerPath || vid.videoWidth === 0 || vid.videoHeight === 0) {
      showToast("Play or seek to a frame first");
      return;
    }
    const baseName = fileNameFromPath(viewerPath).replace(/\.[^.]+$/, "");
    const sec = vid.currentTime.toFixed(1).replace(".", "s");
    const dest = await pickExportPath(`${baseName}_frame_${sec}.png`, "png");
    if (!dest) return;

    const canvas = document.createElement("canvas");
    canvas.width = vid.videoWidth;
    canvas.height = vid.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(vid, 0, 0);
    canvas.toBlob(async (blob) => {
      if (!blob) return;
      try {
        const bytes = new Uint8Array(await blob.arrayBuffer());
        await saveBinaryFile(dest, bytes);
        showToast(`Saved video frame to ${fileNameFromPath(dest)}`);
      } catch (err) {
        showToast(String(err));
      }
    }, "image/png");
  }, [viewerPath, showToast]);

  if (!viewerPath) return null;

  const transform = `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom * straightenScale}) rotate(${rotation + straightenDeg}deg) scaleX(${flipX ? -1 : 1}) scaleY(${flipY ? -1 : 1})`;
  const displayName = inspection?.file.fileName ?? fileNameFromPath(viewerPath);
  const clipPath = `inset(${(recipe.cropY * 100).toFixed(2)}% ${((1 - recipe.cropX - recipe.cropW) * 100).toFixed(2)}% ${((1 - recipe.cropY - recipe.cropH) * 100).toFixed(2)}% ${(recipe.cropX * 100).toFixed(2)}%)`;
  const cssFilter = computeRecipeCssFilter(recipe);
  const rightCompareCandidate = hasNext
    ? viewerSiblings[currentIndex + 1]
    : hasPrev
      ? viewerSiblings[currentIndex - 1]
      : viewerPath;

  return (
    <div
      className={cn(
        "viewer-overlay",
        isFullscreen && "viewer-overlay--fullscreen",
        hudIdle && "viewer-overlay--idle"
      )}
      role="dialog"
      aria-label={`Image viewer: ${displayName}`}
    >
      {/* Re-innovated 3-Zone Windows 11 Command Header */}
      <header className="vw-header">
        {/* Zone 1: Back (hidden in standalone pop-out!) + Filename + crisp metadata subline */}
        <div className="vw-header-left">
          {!isPopout && (
            <Tooltip label="Back to library">
              <button
                type="button"
                className="vw-back-btn"
                onClick={() => void handleClose()}
                aria-label="Close viewer"
              >
                <ArrowLeftIcon size={16} />
              </button>
            </Tooltip>
          )}
          <div className="vw-file-meta">
            <span className="vw-filename" title={viewerPath}>
              {displayName}
            </span>
            <div className="vw-submeta">
              {inspection && <span>{inspection.format.descriptor.label}</span>}
              {naturalSize && (
                <span>
                  {naturalSize.w} × {naturalSize.h}
                </span>
              )}
              {inspection && <span>{formatBytes(inspection.file.sizeBytes)}</span>}
              {inspection?.format.extensionMismatch && (
                <span className="vw-warn-chip" title="File content differs from extension">
                  Mismatch
                </span>
              )}
            </div>
          </div>
          {motionInfo && !inspection?.isVideo && (
            <button
              type="button"
              className={cn("live-badge", playingMotion && "live-badge--active")}
              onClick={() => void handleToggleMotionPhoto()}
              aria-pressed={playingMotion}
              title={motionInfo.kind === "live_paired" ? "Live Photo (paired video)" : "Motion Photo"}
            >
              <span className="live-badge-dot" />
              <span>{playingMotion ? "STOP" : "LIVE"}</span>
            </button>
          )}
        </div>

        {/* Zone 2: Centered Primary Command Island — Edit, Zoom, Transform & Actions (all in ONE slim top bar!) */}
        <div className="vw-command-island" role="toolbar" aria-label="Photo actions">
          {!inspection?.isVideo && (
            <button
              type="button"
              className={cn("vw-pill-btn", showEditor && "vw-pill-btn--active")}
              onClick={() => {
                setShowInfo(false);
                setShowEditor((prev) => !prev);
              }}
              aria-pressed={showEditor}
            >
              <SlidersIcon size={14} />
              <span>Edit</span>
            </button>
          )}
          <button
            type="button"
            className={cn("vw-pill-btn", showInfo && "vw-pill-btn--active")}
            onClick={() => {
              setShowEditor(false);
              setShowInfo((prev) => !prev);
            }}
            aria-pressed={showInfo}
          >
            <InfoIcon size={14} />
            <span>Info</span>
          </button>

          {!loading && !error && imageUrl && !inspection?.isVideo && (
            <>
              <span className="vw-divider" aria-hidden="true" />
              <Tooltip label="Zoom out">
                <button type="button" className="vw-icon-pill" onClick={() => zoomBy(0.8)} aria-label="Zoom out">
                  <ZoomOutIcon size={15} />
                </button>
              </Tooltip>
              <Tooltip label="Fit window">
                <button
                  type="button"
                  className={cn("vw-zoom-btn", fitMode === "fit" && "vw-icon-pill--active")}
                  onClick={() => {
                    setFitMode("fit");
                    setPan({ x: 0, y: 0 });
                  }}
                >
                  {Math.round(zoom * 100)}%
                </button>
              </Tooltip>
              <Tooltip label="Zoom in">
                <button type="button" className="vw-icon-pill" onClick={() => zoomBy(1.25)} aria-label="Zoom in">
                  <ZoomInIcon size={15} />
                </button>
              </Tooltip>
              <Tooltip label="Actual size 100%">
                <button
                  type="button"
                  className={cn("vw-zoom-btn", fitMode === "actual" && "vw-icon-pill--active")}
                  onClick={() => {
                    setFitMode("actual");
                    setPan({ x: 0, y: 0 });
                  }}
                >
                  1:1
                </button>
              </Tooltip>
              <span className="vw-divider" aria-hidden="true" />
              <Tooltip label="Rotate left">
                <button type="button" className="vw-icon-pill" onClick={() => rotateBy(-90)} aria-label="Rotate left">
                  <RotateLeftIcon size={15} />
                </button>
              </Tooltip>
              <Tooltip label="Rotate right">
                <button type="button" className="vw-icon-pill" onClick={() => rotateBy(90)} aria-label="Rotate right">
                  <RotateRightIcon size={15} />
                </button>
              </Tooltip>
              <Tooltip label="Flip horizontal">
                <button
                  type="button"
                  className={cn("vw-icon-pill", flipX && "vw-icon-pill--active")}
                  onClick={toggleFlipH}
                  aria-label="Flip horizontal"
                >
                  <FlipHorizontalIcon size={15} />
                </button>
              </Tooltip>
              <Tooltip label="Flip vertical">
                <button
                  type="button"
                  className={cn("vw-icon-pill", flipY && "vw-icon-pill--active")}
                  onClick={toggleFlipV}
                  aria-label="Flip vertical"
                >
                  <FlipVerticalIcon size={15} />
                </button>
              </Tooltip>
            </>
          )}

          {inspection?.isVideo && (
            <button
              type="button"
              className="vw-pill-btn"
              onClick={() => void handleSaveVideoFrame()}
              aria-label="Save current video frame"
            >
              <CameraFrameIcon size={15} />
              <span>Save Frame</span>
            </button>
          )}
          <span className="vw-divider" aria-hidden="true" />
          {libraryItem && (
            <Tooltip label={libraryItem.isFavorite ? "Remove favorite" : "Favorite"}>
              <button
                type="button"
                className="vw-icon-pill"
                style={libraryItem.isFavorite ? { color: "#e11d48" } : undefined}
                onClick={() => void toggleFavorite(libraryItem)}
                aria-label="Toggle favorite"
                aria-pressed={libraryItem.isFavorite}
              >
                {libraryItem.isFavorite ? <HeartFilledIcon size={16} /> : <HeartIcon size={16} />}
              </button>
            </Tooltip>
          )}
          <Tooltip label="Delete (Recycle Bin)">
            <button
              type="button"
              className="vw-icon-pill vw-icon-pill--danger"
              onClick={() => void handleTrashCurrent()}
              aria-label="Move to Recycle Bin"
            >
              <TrashIcon size={15} />
            </button>
          </Tooltip>
          <Tooltip label="Copy image">
            <button
              type="button"
              className="vw-icon-pill"
              onClick={() => {
                copyImageToClipboard(viewerPath)
                  .then(() => showToast("Copied image to clipboard"))
                  .catch((err) => showToast(String(err)));
              }}
              aria-label="Copy image to clipboard"
            >
              <CopyIcon size={15} />
            </button>
          </Tooltip>
          {!isPopout && (
            <Tooltip label="Pop out window">
              <button
                type="button"
                className="vw-icon-pill"
                onClick={() => {
                  const isDark = document.documentElement.getAttribute("data-theme") === "dark";
                  openPopoutWindow(viewerPath, isDark)
                    .then(() => showToast("Opened photo in a new window"))
                    .catch((err) => showToast(String(err)));
                }}
                aria-label="Pop out into new window"
              >
                <PopoutIcon size={15} />
              </button>
            </Tooltip>
          )}

          {/* Clean grouped "More" menu keeps every single power feature 1 click away */}
          <div className="popover-anchor" ref={actionsMenuRef}>
            <Tooltip label="More actions">
              <button
                type="button"
                className={cn("vw-icon-pill", externalMenuOpen && "vw-icon-pill--active")}
                onClick={() => setExternalMenuOpen((p) => !p)}
                aria-label="More actions"
                aria-expanded={externalMenuOpen}
              >
                <MoreDotsIcon size={16} />
              </button>
            </Tooltip>
            {externalMenuOpen && (
              <div className="popover vw-more-menu" role="menu" aria-label="More photo actions">
                <button
                  type="button"
                  role="menuitem"
                  className="popover-item"
                  onClick={() => {
                    setExternalMenuOpen(false);
                    setFitMode("width");
                    setPan({ x: 0, y: 0 });
                  }}
                >
                  <span className="vw-menu-row"><FitWidthIcon size={14} /> Fit width</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="popover-item"
                  onClick={() => {
                    setExternalMenuOpen(false);
                    setFitMode("height");
                    setPan({ x: 0, y: 0 });
                  }}
                >
                  <span className="vw-menu-row"><FitHeightIcon size={14} /> Fit height</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="popover-item"
                  onClick={() => {
                    setExternalMenuOpen(false);
                    setFitMode("fit");
                    setPan({ x: 0, y: 0 });
                  }}
                >
                  <span className="vw-menu-row"><FitScreenIcon size={14} /> Fit to window</span>
                </button>
                <div className="popover-divider" />
                <button
                  type="button"
                  role="menuitem"
                  className="popover-item"
                  onClick={handleOpenRename}
                >
                  <span className="vw-menu-row"><EditIcon size={14} /> Rename…</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="popover-item"
                  onClick={() => {
                    setExternalMenuOpen(false);
                    setCompareOpen(true);
                  }}
                >
                  <span className="vw-menu-row"><CompareIcon size={14} /> Compare side by side</span>
                </button>
                {viewerSiblings.length > 1 && (
                  <button
                    type="button"
                    role="menuitem"
                    className="popover-item"
                    onClick={() => {
                      setExternalMenuOpen(false);
                      setSlideshowActive((prev) => !prev);
                    }}
                  >
                    <span className="vw-menu-row">
                      {slideshowActive ? <PauseIcon size={14} /> : <PlayIcon size={14} />}
                      {slideshowActive ? "Pause slideshow" : "Start slideshow"}
                    </span>
                  </button>
                )}
                {!inspection?.isVideo && (
                  <button
                    type="button"
                    role="menuitem"
                    className="popover-item"
                    onClick={() => {
                      setExternalMenuOpen(false);
                      handleRunOcr();
                    }}
                  >
                    <span className="vw-menu-row"><TextScanIcon size={14} /> Extract text (OCR)</span>
                  </button>
                )}
                <div className="popover-divider" />
                <button
                  type="button"
                  role="menuitem"
                  className="popover-item"
                  onClick={() => {
                    setExternalMenuOpen(false);
                    setAsWallpaper(viewerPath)
                      .then(() => showToast("Updated desktop wallpaper"))
                      .catch((err) => showToast(String(err)));
                  }}
                >
                  <span className="vw-menu-row"><WallpaperIcon size={14} /> Set as wallpaper</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="popover-item"
                  onClick={() => {
                    setExternalMenuOpen(false);
                    printImage(viewerPath).catch((err) => showToast(String(err)));
                  }}
                >
                  <span className="vw-menu-row"><PrintIcon size={14} /> Print</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="popover-item"
                  onClick={() => {
                    setExternalMenuOpen(false);
                    void revealItemInExplorer(viewerPath);
                  }}
                >
                  <span className="vw-menu-row"><FolderOpenIcon size={14} /> Reveal in Explorer</span>
                </button>
                <div className="popover-divider" />
                <button
                  type="button"
                  role="menuitem"
                  className="popover-item"
                  onClick={() => {
                    setExternalMenuOpen(false);
                    openInExternalEditor(viewerPath, "paint").catch((err) => showToast(String(err)));
                  }}
                >
                  <span className="vw-menu-row"><ExternalEditIcon size={14} /> Open in Paint</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="popover-item"
                  onClick={() => {
                    setExternalMenuOpen(false);
                    openInExternalEditor(viewerPath, "choose").catch((err) => showToast(String(err)));
                  }}
                >
                  <span className="vw-menu-row"><ExternalEditIcon size={14} /> Open with another app…</span>
                </button>
                {onOpenGallery && (
                  <>
                    <div className="popover-divider" />
                    <button
                      type="button"
                      role="menuitem"
                      className="popover-item"
                      onClick={() => {
                        setExternalMenuOpen(false);
                        onOpenGallery();
                      }}
                    >
                      <span className="vw-menu-row"><GridIcon size={14} /> Open Photos Gallery</span>
                    </button>
                  </>
                )}
                <div className="popover-divider" />
                <button
                  type="button"
                  role="menuitem"
                  className="popover-item popover-item--danger"
                  onClick={() => {
                    setExternalMenuOpen(false);
                    void handleTrashCurrent();
                  }}
                >
                  <span className="vw-menu-row"><TrashIcon size={14} /> Move to Recycle Bin</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Zone 3: Counter + Filmstrip + Open with + Fullscreen */}
        <div className="vw-header-right">
          {viewerSiblings.length > 1 && currentIndex >= 0 && (
            <span className="vw-counter-pill">
              {currentIndex + 1} / {viewerSiblings.length}
            </span>
          )}
          {viewerSiblings.length > 1 && (
            <Tooltip label={showFilmstrip ? "Hide filmstrip" : "Show filmstrip"}>
              <button
                type="button"
                className={cn("vw-icon-pill", showFilmstrip && "vw-icon-pill--active")}
                onClick={() => setShowFilmstrip((prev) => !prev)}
                aria-label="Toggle filmstrip"
                aria-pressed={showFilmstrip}
              >
                <FilmstripIcon size={16} />
              </button>
            </Tooltip>
          )}
          <div className="popover-anchor" ref={openWithRef}>
            <button
              type="button"
              className="vw-openwith-btn"
              onClick={() => setOpenWithOpen((p) => !p)}
              aria-expanded={openWithOpen}
              aria-label="Open with"
            >
              <span>Open with</span>
              <ChevronDownIcon size={12} />
            </button>
            {openWithOpen && (
              <div className="popover vw-more-menu" role="menu" aria-label="Open with">
                <button
                  type="button"
                  role="menuitem"
                  className="popover-item"
                  onClick={() => {
                    setOpenWithOpen(false);
                    openInExternalEditor(viewerPath, "paint").catch((err) => showToast(String(err)));
                  }}
                >
                  <span className="vw-menu-row"><ExternalEditIcon size={14} /> Paint</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="popover-item"
                  onClick={() => {
                    setOpenWithOpen(false);
                    openInExternalEditor(viewerPath, "choose").catch((err) => showToast(String(err)));
                  }}
                >
                  <span className="vw-menu-row"><ExternalEditIcon size={14} /> Choose another app…</span>
                </button>
                <div className="popover-divider" />
                <button
                  type="button"
                  role="menuitem"
                  className="popover-item"
                  onClick={() => {
                    setOpenWithOpen(false);
                    void revealItemInExplorer(viewerPath);
                  }}
                >
                  <span className="vw-menu-row"><FolderOpenIcon size={14} /> Reveal in Explorer</span>
                </button>
              </div>
            )}
          </div>
          <Tooltip label={isFullscreen ? "Exit fullscreen" : "Fullscreen"}>
            <button
              type="button"
              className="vw-icon-pill"
              onClick={() => void toggleFullscreen()}
              aria-label="Toggle fullscreen"
            >
              {isFullscreen ? <ExitFullscreenIcon size={16} /> : <FullscreenIcon size={16} />}
            </button>
          </Tooltip>
        </div>
      </header>

      <div className="viewer-body">
        <div
          ref={stageRef}
          className={cn(
            "viewer-stage",
            isPannable && !isPanning && "viewer-stage--pannable",
            isPanning && "viewer-stage--panning"
          )}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onDoubleClick={handleDoubleClick}
        >
          {slideshowActive && (
            <div className="slideshow-progress" aria-hidden="true">
              <div
                key={viewerPath}
                className="slideshow-progress-bar"
                style={{
                  animation: `slideshow-fill ${Math.max(1, settings.slideshowIntervalSec || 4)}s linear forwards`,
                }}
              />
            </div>
          )}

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

          {!loading && !error && imageUrl && inspection?.isVideo && (
            <video
              ref={videoRef}
              key={viewerPath}
              src={imageUrl}
              crossOrigin="anonymous"
              controls
              autoPlay
              playsInline
              preload="metadata"
              className="viewer-video"
              onPointerDown={(e) => e.stopPropagation()}
              onDoubleClick={(e) => e.stopPropagation()}
            />
          )}

          {!loading && !error && imageUrl && !inspection?.isVideo && (
            <>
              {peekingOriginal && <div className="peek-badge">Showing Original</div>}
              {playingMotion && motionVideoUrl ? (
                <video
                  src={motionVideoUrl}
                  autoPlay
                  loop
                  playsInline
                  controls
                  className="viewer-video"
                  onPointerDown={(e) => e.stopPropagation()}
                  onDoubleClick={(e) => e.stopPropagation()}
                />
              ) : (
                <img
                  key={viewerPath}
                  ref={imgRef}
                  src={peekingOriginal ? imageUrl : (editedPreviewUrl ?? imageUrl)}
                  alt={displayName}
                  draggable={false}
                  className={cn(
                    "viewer-image",
                    "viewer-image--fade",
                    !isPanning && !isWheelZooming && "viewer-image--smooth",
                    (inspection?.image?.hasAlpha || Boolean(editedPreviewUrl)) && "viewer-image--alpha"
                  )}
                  style={{
                    transform,
                    filter: peekingOriginal ? "none" : cssFilter,
                    clipPath: cropMode || peekingOriginal ? undefined : clipPath,
                  }}
                  onLoad={(event) => {
                    const img = event.currentTarget;
                    setNaturalSize({ w: img.naturalWidth, h: img.naturalHeight });
                  }}
                />
              )}
              {Math.abs(straightenDeg) > 0.05 && showEditor && (
                <div className="straighten-grid" aria-hidden="true">
                  <span /><span /><span />
                  <span /><span /><span />
                  <span /><span /><span />
                </div>
              )}
              {cropMode && cropImageRect.width > 0 && (
                <CropOverlay
                  imageRect={cropImageRect}
                  recipe={recipe}
                  onChange={updateRecipe}
                />
              )}
              {showEditor && brushTool && !cropMode && cropImageRect.width > 0 && (
                <BrushOverlay
                  imageRect={cropImageRect}
                  tool={brushTool}
                  brushRadiusPx={brushSize}
                  color={markupColor}
                  strokes={strokes}
                  markups={markups}
                  onAddStroke={(s) =>
                    history.commit(
                      (prev) => ({ ...prev, strokes: [...prev.strokes, s] }),
                      brushTool === "blur" ? "Blur Stroke" : "Erase Stroke"
                    )
                  }
                  onAddMarkup={(m) =>
                    history.commit(
                      (prev) => ({ ...prev, markups: [...prev.markups, m] }),
                      m.tool === "arrow"
                        ? "Draw Arrow"
                        : m.tool === "rect"
                        ? "Draw Box"
                        : m.tool === "highlighter"
                        ? "Highlight"
                        : "Draw Pen"
                    )
                  }
                />
              )}
            </>
          )}
        </div>

        {showInfo && (
          <MetadataPanel
            inspection={inspection}
            histogram={histogram}
            histogramLoading={histogramLoading}
            ocrResult={ocrResult}
            ocrLoading={ocrLoading}
            onRunOcr={handleRunOcr}
            onCopyText={(text) => {
              navigator.clipboard
                .writeText(text)
                .then(() => showToast("Copied extracted text"))
                .catch(() => showToast("Could not copy text"));
            }}
          />
        )}

        {showEditor && !error && !inspection?.isVideo && (
          <EditorPanel
            sourcePath={viewerPath}
            fileName={displayName}
            orientation={inspection?.exif.orientation ?? null}
            previewUrl={editedPreviewUrl ?? imageUrl}
            histogram={histogram}
            recipe={recipe}
            canUndo={history.canUndo}
            canRedo={history.canRedo}
            undoLabel={history.undoLabel}
            redoLabel={history.redoLabel}
            historyEntries={history.entries}
            historyIndex={history.index}
            onJumpHistory={handleJumpHistory}
            onChange={updateRecipe}
            onUndo={handleUndo}
            onRedo={handleRedo}
            onReset={handleResetRecipe}
            onSaveRecipe={libraryItem ? handleSaveRecipe : undefined}
            onToast={showToast}
            onPeekChange={setPeekingOriginal}
            imageAspect={naturalSize && naturalSize.h > 0 ? naturalSize.w / naturalSize.h : 1.5}
            cropMode={cropMode}
            onToggleCropMode={() => {
              if (!cropMode) {
                setBrushTool(null);
                setFitMode("fit");
              }
              setCropMode((prev) => !prev);
            }}
            activeTab={studioTab}
            onTabChange={setStudioTab}
            brushTool={brushTool}
            onBrushToolChange={(t) => {
              if (t) {
                setCropMode(false);
                setFitMode("fit");
              }
              setBrushTool(t);
            }}
            brushSize={brushSize}
            onBrushSizeChange={setBrushSize}
            markupColor={markupColor}
            onMarkupColorChange={setMarkupColor}
            strokes={strokes}
            markups={markups}
            onClearStrokes={() =>
              history.commit((prev) => ({ ...prev, strokes: [] }), "Clear Strokes")
            }
            onClearMarkups={() =>
              history.commit((prev) => ({ ...prev, markups: [] }), "Clear Markup")
            }
            onUndoMarkup={handleUndo}
            onRunBgRemove={handleRunBgRemove}
            onRunBrushErase={handleRunBrushErase}
            onRunBrushBlur={handleRunBrushBlur}
            onSaveMarkupPng={handleSaveMarkupPng}
            hasRasterEdits={Boolean(editedPreviewUrl)}
            onRevertRaster={() => {
              history.commit((prev) => ({ ...prev, editedPreviewUrl: null }), "Revert Cutout");
              showToast("Reverted to original image (Undo to restore)");
            }}
            busy={studioBusy}
          />
        )}
      </div>

      {showFilmstrip && !isFullscreen && viewerSiblings.length > 1 && (
        <FilmstripBar
          siblings={viewerSiblings}
          currentIndex={currentIndex}
          libraryByPath={libraryByPath}
          onSelectIndex={goToViewerIndex}
        />
      )}

      {renameOpen && (
        <div
          className="modal-backdrop"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setRenameOpen(false);
          }}
        >
          <form
            className="modal-card"
            onSubmit={(e) => {
              e.preventDefault();
              void handleSubmitRename(renameValue);
            }}
          >
            <h2 className="modal-title">Rename file</h2>
            <p className="modal-desc">
              Rename <strong>{displayName}</strong> on disk.
            </p>
            <input
              type="text"
              className="modal-input"
              value={renameValue}
              autoFocus
              onChange={(e) => setRenameValue(e.target.value)}
              aria-label="New filename"
            />
            <div className="modal-actions">
              <button type="button" className="outline-btn" onClick={() => setRenameOpen(false)}>
                Cancel
              </button>
              <button type="submit" className="secondary-btn" style={{ marginTop: 0 }}>
                Rename
              </button>
            </div>
          </form>
        </div>
      )}

      {compareOpen && (
        <CompareOverlay
          leftPath={viewerPath}
          initialRightPath={rightCompareCandidate}
          onClose={() => setCompareOpen(false)}
        />
      )}
    </div>
  );
}
