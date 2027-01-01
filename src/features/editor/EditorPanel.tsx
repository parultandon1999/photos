import { useEffect, useMemo, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import {
  BlurDropIcon,
  ChevronDownIcon,
  CropIcon,
  DownloadIcon,
  EraserIcon,
  EyeIcon,
  HistoryIcon,
  PaletteIcon,
  PenIcon,
  RedoIcon,
  ResetIcon,
  ScissorsIcon,
  SlidersIcon,
  SparkleIcon,
  UndoIcon,
} from "@/components/Icons";
import { Tooltip } from "@/components/Tooltip";
import { ActiveCanvasTool, MarkupItem } from "@/features/editor/BrushOverlay";
import { StudioSlider } from "@/features/editor/StudioSlider";
import { HistoryEntry } from "@/features/editor/useEditHistory";
import {
  autoEnhanceImage,
  deleteBgModel,
  deleteLamaModel,
  downloadBgModel,
  downloadLamaModel,
  exportEditedImage,
  getBgModelStatus,
  getLamaModelStatus,
  importBgModel,
  importLamaModel,
  isTauriEnvironment,
  pickExportPath,
  pickOnnxModelFile,
} from "@/services/tauriClient";
import {
  BgModelDownloadProgress,
  BgModelStatus,
  BgRemoveOptions,
  BrushStroke,
  DEFAULT_EDIT_RECIPE,
  EditRecipe,
  HistogramData,
} from "@/types";
import { cn } from "@/utils/cn";

export type StudioTab = "adjust" | "presets" | "erase" | "markup";

interface EditorPanelProps {
  sourcePath: string;
  fileName: string;
  orientation: number | null;
  previewUrl?: string | null;
  histogram?: HistogramData | null;
  recipe: EditRecipe;
  canUndo: boolean;
  canRedo: boolean;
  undoLabel?: string | null;
  redoLabel?: string | null;
  historyEntries?: HistoryEntry[];
  historyIndex?: number;
  onJumpHistory?: (index: number) => void;
  onChange: (next: EditRecipe, label?: string, coalesceKey?: string) => void;
  onUndo: () => void;
  onRedo: () => void;
  onReset: () => void;
  onSaveRecipe?: () => void;
  onToast: (message: string) => void;
  onPeekChange?: (peeking: boolean) => void;
  imageAspect?: number;
  cropMode: boolean;
  onToggleCropMode: () => void;
  activeTab: StudioTab;
  onTabChange: (tab: StudioTab) => void;
  brushTool: ActiveCanvasTool | null;
  onBrushToolChange: (tool: ActiveCanvasTool | null) => void;
  brushSize: number;
  onBrushSizeChange: (size: number) => void;
  markupColor: string;
  onMarkupColorChange: (color: string) => void;
  strokes: BrushStroke[];
  markups: MarkupItem[];
  onClearStrokes: () => void;
  onClearMarkups: () => void;
  onUndoMarkup: () => void;
  onRunBgRemove: (opts: BgRemoveOptions) => Promise<void>;
  onRunBrushErase: () => Promise<void>;
  onRunBrushBlur: () => Promise<void>;
  onSaveMarkupPng: () => Promise<void>;
  hasRasterEdits: boolean;
  onRevertRaster: () => void;
  busy: boolean;
}

type SectionKey = "light" | "color" | "detail" | "crop";

const TAB_ORDER: StudioTab[] = ["adjust", "presets", "erase", "markup"];

const LIGHT_KEYS: Array<keyof EditRecipe> = [
  "exposure",
  "brightness",
  "contrast",
  "highlights",
  "shadows",
  "whites",
  "blacks",
];
const COLOR_KEYS: Array<keyof EditRecipe> = [
  "saturation",
  "vibrance",
  "temperature",
  "tint",
];
const DETAIL_KEYS: Array<keyof EditRecipe> = [
  "sharpness",
  "clarity",
  "vignette",
  "grain",
  "fade",
  "blur",
  "blackAndWhite",
];

const CROP_PRESETS: Array<{ label: string; ratio: number | null }> = [
  { label: "Full", ratio: null },
  { label: "1:1", ratio: 1 },
  { label: "4:3", ratio: 4 / 3 },
  { label: "3:2", ratio: 3 / 2 },
  { label: "16:9", ratio: 16 / 9 },
];

const COLOR_PRESETS: Array<{ name: string; patch: Partial<EditRecipe> }> = [
  { name: "Original", patch: { ...DEFAULT_EDIT_RECIPE } },
  { name: "Vivid", patch: { contrast: 18, vibrance: 32, saturation: 10, clarity: 15, sharpness: 15 } },
  { name: "Warm Film", patch: { temperature: 22, contrast: 10, fade: 18, grain: 22, vignette: -20 } },
  { name: "Cool Fade", patch: { temperature: -20, fade: 24, contrast: -6, highlights: -14, shadows: 14 } },
  { name: "Portra Soft", patch: { exposure: 8, temperature: 10, contrast: -8, vibrance: 16, fade: 14, shadows: 18 } },
  { name: "Golden Hour", patch: { temperature: 32, tint: 6, exposure: 6, vibrance: 24, vignette: -18 } },
  { name: "Editorial", patch: { saturation: -26, contrast: 18, clarity: 22, fade: 10, vignette: -24 } },
  { name: "B&W Classic", patch: { blackAndWhite: true, contrast: 22, clarity: 18, grain: 14 } },
  { name: "Noir", patch: { blackAndWhite: true, contrast: 48, shadows: -28, vignette: -42, grain: 20 } },
  { name: "Dreamy", patch: { blur: 18, fade: 22, exposure: 8, temperature: 8, vignette: -14 } },
];

const BG_OPTIONS: Array<{
  id: BgRemoveOptions["backgroundMode"];
  label: string;
  swatchClass?: string;
  background?: string;
}> = [
  { id: "transparent", label: "Cutout", swatchClass: "st-bg-swatch--checker" },
  { id: "white", label: "White", background: "#ffffff" },
  { id: "warm", label: "Warm", background: "#f5f4f0" },
  { id: "black", label: "Dark", background: "#141413" },
  { id: "blur", label: "Bokeh", swatchClass: "st-bg-swatch--blur" },
];

const MARKUP_COLORS = ["#ef4444", "#f59e0b", "#10b981", "#3b82f6", "#171715", "#ffffff"];

export function computeRecipeCssFilter(recipe: EditRecipe): string {
  const bright = Math.max(
    0.1,
    1 + (recipe.brightness / 100) * 0.65 + (recipe.exposure / 100) * 0.85 + (recipe.shadows / 100) * 0.14
  );
  const contrast = Math.max(
    0.1,
    1 + (recipe.contrast / 100) * 0.85 + (recipe.clarity / 100) * 0.18 - (recipe.fade / 100) * 0.2
  );
  const sat = recipe.blackAndWhite
    ? 0
    : Math.max(0, 1 + recipe.saturation / 100 + (recipe.vibrance / 100) * 0.55);
  const sepia = recipe.temperature > 0 ? (recipe.temperature / 100) * 0.35 : 0;
  const hue = recipe.tint * 0.3 + (recipe.temperature < 0 ? recipe.temperature * 0.18 : 0);
  const blurPx = recipe.blur > 0.5 ? (recipe.blur / 100) * 8 : 0;

  return `brightness(${bright.toFixed(3)}) contrast(${contrast.toFixed(3)}) saturate(${sat.toFixed(3)}) sepia(${sepia.toFixed(3)}) hue-rotate(${hue.toFixed(1)}deg)${blurPx > 0 ? ` blur(${blurPx.toFixed(1)}px)` : ""}`;
}

function buildHistogramPath(values: number[], maxVal: number): string {
  if (values.length === 0 || maxVal <= 0) return "";
  const w = 256;
  const h = 48;
  const step = w / Math.max(1, values.length - 1);
  let d = `M 0 ${h}`;
  for (let i = 0; i < values.length; i++) {
    const y = h - (values[i] / maxVal) * (h - 4);
    d += ` L ${(i * step).toFixed(1)} ${y.toFixed(1)}`;
  }
  d += ` L ${w} ${h} Z`;
  return d;
}

export function EditorPanel({
  sourcePath,
  fileName,
  orientation,
  previewUrl,
  histogram,
  recipe,
  canUndo,
  canRedo,
  undoLabel,
  redoLabel,
  historyEntries = [],
  historyIndex = 0,
  onJumpHistory,
  onChange,
  onUndo,
  onRedo,
  onReset,
  onSaveRecipe,
  onToast,
  onPeekChange,
  imageAspect = 1.5,
  cropMode,
  onToggleCropMode,
  activeTab,
  onTabChange,
  brushTool,
  onBrushToolChange,
  brushSize,
  onBrushSizeChange,
  markupColor,
  onMarkupColorChange,
  strokes,
  markups,
  onClearStrokes,
  onClearMarkups,
  onUndoMarkup,
  onRunBgRemove,
  onRunBrushErase,
  onRunBrushBlur,
  onSaveMarkupPng,
  hasRasterEdits,
  onRevertRaster,
  busy,
}: EditorPanelProps) {
  const [exportFormat, setExportFormat] = useState<"jpeg" | "png" | "webp">("jpeg");
  const [quality, setQuality] = useState(90);
  const [exporting, setExporting] = useState(false);
  const [enhancing, setEnhancing] = useState(false);
  const [activePreset, setActivePreset] = useState<string>("Original");
  const [filterStrength, setFilterStrength] = useState<number>(100);
  const [historyOpen, setHistoryOpen] = useState(false);
  const historyRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!historyOpen) return;
    const onDown = (e: MouseEvent) => {
      if (historyRef.current && !historyRef.current.contains(e.target as Node)) {
        setHistoryOpen(false);
      }
    };
    window.addEventListener("mousedown", onDown);
    return () => window.removeEventListener("mousedown", onDown);
  }, [historyOpen]);
  const [openSections, setOpenSections] = useState<Record<SectionKey, boolean>>({
    light: true,
    color: true,
    detail: false,
    crop: false,
  });

  const [bgOpts, setBgOpts] = useState<BgRemoveOptions>({
    tolerance: 26,
    feather: 2,
    backgroundMode: "transparent",
    blurRadius: 10,
  });

  const [modelStatus, setModelStatus] = useState<BgModelStatus | null>(null);
  const [modelDownloading, setModelDownloading] = useState(false);
  const [modelProgress, setModelProgress] = useState<BgModelDownloadProgress | null>(null);
  const [modelError, setModelError] = useState<string | null>(null);

  const [lamaStatus, setLamaStatus] = useState<BgModelStatus | null>(null);
  const [lamaDownloading, setLamaDownloading] = useState(false);
  const [lamaProgress, setLamaProgress] = useState<BgModelDownloadProgress | null>(null);
  const [lamaError, setLamaError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void getBgModelStatus()
      .then((status) => {
        if (active) setModelStatus(status);
      })
      .catch(() => {
        if (active) {
          setModelStatus({ installed: false, modelName: null, modelPath: null, sizeBytes: 0 });
        }
      });

    void getLamaModelStatus()
      .then((status) => {
        if (active) setLamaStatus(status);
      })
      .catch(() => {
        if (active) {
          setLamaStatus({ installed: false, modelName: null, modelPath: null, sizeBytes: 0 });
        }
      });

    if (!isTauriEnvironment()) return;
    let unlistenBg: (() => void) | undefined;
    let unlistenLama: (() => void) | undefined;
    void listen<BgModelDownloadProgress>("ai:model-progress", (event) => {
      if (active) setModelProgress(event.payload);
    }).then((fn) => {
      unlistenBg = fn;
    });
    void listen<BgModelDownloadProgress>("ai:lama-progress", (event) => {
      if (active) setLamaProgress(event.payload);
    }).then((fn) => {
      unlistenLama = fn;
    });

    return () => {
      active = false;
      if (unlistenBg) unlistenBg();
      if (unlistenLama) unlistenLama();
    };
  }, []);

  const formatMb = (bytes: number) => `${(bytes / (1024 * 1024)).toFixed(1)} MB`;

  const formatModelLabel = (name: string | null) => {
    if (!name) return "AI Model";
    if (name.includes("quantized")) return "RMBG-1.4 AI";
    if (name.includes("rmbg-1.4")) return "RMBG-1.4 Full";
    return name.replace(/\.onnx$/i, "");
  };

  const handleDownloadModel = async (fullPrecision: boolean) => {
    setModelError(null);
    setModelDownloading(true);
    setModelProgress({
      downloaded: 0,
      total: fullPrecision ? 176_153_355 : 44_403_226,
      percent: 0,
    });
    try {
      const next = await downloadBgModel(fullPrecision);
      setModelStatus(next);
      onToast(
        fullPrecision
          ? "Downloaded RMBG-1.4 Full AI model (ready offline)"
          : "Downloaded RMBG-1.4 AI model (ready offline)"
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setModelError(msg);
      onToast(msg);
    } finally {
      setModelDownloading(false);
      setModelProgress(null);
    }
  };

  const handleImportModel = async () => {
    setModelError(null);
    try {
      const sourcePath = await pickOnnxModelFile();
      if (!sourcePath) return;
      const next = await importBgModel(sourcePath);
      setModelStatus(next);
      onToast("Imported local ONNX model (ready offline)");
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setModelError(msg);
      onToast(msg);
    }
  };

  const handleDeleteModel = async () => {
    setModelError(null);
    try {
      const next = await deleteBgModel();
      setModelStatus(next);
      onToast("Removed AI background model");
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setModelError(msg);
      onToast(msg);
    }
  };

  const handleDownloadLama = async () => {
    setLamaError(null);
    setLamaDownloading(true);
    setLamaProgress({ downloaded: 0, total: 208_044_816, percent: 0 });
    try {
      const next = await downloadLamaModel();
      setLamaStatus(next);
      onToast("Downloaded LaMa AI Object Eraser (ready offline)");
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setLamaError(msg);
      onToast(msg);
    } finally {
      setLamaDownloading(false);
      setLamaProgress(null);
    }
  };

  const handleImportLama = async () => {
    setLamaError(null);
    try {
      const sourcePath = await pickOnnxModelFile();
      if (!sourcePath) return;
      const next = await importLamaModel(sourcePath);
      setLamaStatus(next);
      onToast("Imported local LaMa ONNX model (ready offline)");
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setLamaError(msg);
      onToast(msg);
    }
  };

  const handleDeleteLama = async () => {
    setLamaError(null);
    try {
      const next = await deleteLamaModel();
      setLamaStatus(next);
      onToast("Removed LaMa AI eraser model");
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setLamaError(msg);
      onToast(msg);
    }
  };

  const toggleSection = (key: SectionKey) => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const isSectionModified = (keys: Array<keyof EditRecipe>) =>
    keys.some((k) => recipe[k] !== DEFAULT_EDIT_RECIPE[k]);

  const isCropModified =
    Math.abs(recipe.straighten) > 0.05 ||
    recipe.cropX > 0.001 ||
    recipe.cropY > 0.001 ||
    recipe.cropW < 0.999 ||
    recipe.cropH < 0.999;

  const resetSection = (name: string, keys: Array<keyof EditRecipe>) => {
    const patch: Partial<EditRecipe> = {};
    for (const k of keys) {
      (patch as Record<string, unknown>)[k] = DEFAULT_EDIT_RECIPE[k];
    }
    onChange({ ...recipe, ...patch }, `Reset ${name}`);
  };

  const applyPreset = (name: string, patch: Partial<EditRecipe>, strengthPct: number) => {
    const scale = strengthPct / 100;
    const scaled: Partial<EditRecipe> = {};
    for (const [k, v] of Object.entries(patch)) {
      if (typeof v === "number") {
        (scaled as Record<string, unknown>)[k] = Math.round(v * scale);
      } else {
        (scaled as Record<string, unknown>)[k] = v;
      }
    }
    setActivePreset(name);
    onChange(
      {
        ...DEFAULT_EDIT_RECIPE,
        rotation: recipe.rotation,
        flipH: recipe.flipH,
        flipV: recipe.flipV,
        cropX: recipe.cropX,
        cropY: recipe.cropY,
        cropW: recipe.cropW,
        cropH: recipe.cropH,
        ...scaled,
      },
      strengthPct < 100 ? `${name} (${strengthPct}%)` : name,
      strengthPct < 100 ? `preset:${name}` : undefined
    );
  };

  const applyCropPreset = (label: string, targetRatio: number | null) => {
    if (targetRatio === null) {
      onChange({ ...recipe, cropX: 0, cropY: 0, cropW: 1, cropH: 1 }, "Crop Reset");
      return;
    }
    const baseRatio = Math.max(0.2, imageAspect);
    if (baseRatio > targetRatio) {
      const cropW = targetRatio / baseRatio;
      onChange(
        { ...recipe, cropX: (1 - cropW) / 2, cropY: 0, cropW, cropH: 1 },
        `Crop ${label}`
      );
    } else {
      const cropH = baseRatio / targetRatio;
      onChange(
        { ...recipe, cropX: 0, cropY: (1 - cropH) / 2, cropW: 1, cropH },
        `Crop ${label}`
      );
    }
  };

  const handleAutoEnhance = async () => {
    setEnhancing(true);
    try {
      const sug = await autoEnhanceImage(sourcePath, orientation);
      onChange(
        {
          ...recipe,
          exposure: sug.exposure,
          contrast: sug.contrast,
          highlights: sug.highlights,
          shadows: sug.shadows,
          vibrance: sug.vibrance,
          sharpness: sug.sharpness,
        },
        "Auto Enhance"
      );
      setActivePreset("Auto");
      onToast("Applied Auto Enhance");
    } catch (err) {
      onToast(String(err));
    } finally {
      setEnhancing(false);
    }
  };

  const handleExport = async () => {
    const dot = fileName.lastIndexOf(".");
    const base = dot > 0 ? fileName.slice(0, dot) : fileName;
    const ext = exportFormat === "jpeg" ? "jpg" : exportFormat;
    const dest = await pickExportPath(`${base}_edited.${ext}`, ext);
    if (!dest) return;

    setExporting(true);
    try {
      await exportEditedImage(sourcePath, dest, orientation, recipe, exportFormat, quality);
      onToast(`Exported edited image to ${dest.split(/[/\\]/).pop()}`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Export failed.");
    } finally {
      setExporting(false);
    }
  };

  const isDirty =
    JSON.stringify(recipe) !== JSON.stringify(DEFAULT_EDIT_RECIPE) || hasRasterEdits;
  const tabIndex = Math.max(0, TAB_ORDER.indexOf(activeTab));

  const histPaths = useMemo(() => {
    if (!histogram || histogram.maxValue <= 0) return null;
    const m = histogram.maxValue;
    return {
      r: buildHistogramPath(histogram.red, m),
      g: buildHistogramPath(histogram.green, m),
      b: buildHistogramPath(histogram.blue, m),
      l: buildHistogramPath(histogram.luminance, m),
    };
  }, [histogram]);

  const activePresetObj = COLOR_PRESETS.find((p) => p.name === activePreset);

  return (
    <aside className="st-panel" aria-label="Editing Studio">
      {/* Studio Header */}
      <div className="st-header">
        <div className="st-title-wrap">
          <span className="st-title">Studio</span>
          {isDirty && (
            <span className="st-dirty-pill">
              <span className="st-dirty-dot" />
              Edited
            </span>
          )}
        </div>
        <div className="st-header-actions">
          {onPeekChange && (
            <Tooltip label="Hold to compare original" shortcut="\" placement="bottom">
              <button
                type="button"
                className="st-icon-btn"
                onMouseDown={() => onPeekChange(true)}
                onMouseUp={() => onPeekChange(false)}
                onMouseLeave={() => onPeekChange(false)}
                onTouchStart={() => onPeekChange(true)}
                onTouchEnd={() => onPeekChange(false)}
                aria-label="Hold to compare original"
              >
                <EyeIcon size={15} />
              </button>
            </Tooltip>
          )}
          <Tooltip label={undoLabel ? `Undo ${undoLabel}` : "Undo"} shortcut="Ctrl+Z" placement="bottom">
            <button
              type="button"
              className="st-icon-btn"
              onClick={onUndo}
              disabled={!canUndo}
              aria-label="Undo edit"
            >
              <UndoIcon size={14} />
            </button>
          </Tooltip>
          <Tooltip label={redoLabel ? `Redo ${redoLabel}` : "Redo"} shortcut="Ctrl+Y" placement="bottom">
            <button
              type="button"
              className="st-icon-btn"
              onClick={onRedo}
              disabled={!canRedo}
              aria-label="Redo edit"
            >
              <RedoIcon size={14} />
            </button>
          </Tooltip>
          {historyEntries.length > 0 && onJumpHistory && (
            <div className="st-history-anchor" ref={historyRef}>
              <Tooltip label="Edit history" placement="bottom">
                <button
                  type="button"
                  className={cn("st-icon-btn", historyOpen && "st-icon-btn--active")}
                  onClick={() => setHistoryOpen((prev) => !prev)}
                  aria-label="Open edit history"
                  aria-expanded={historyOpen}
                >
                  <HistoryIcon size={14} />
                  {historyEntries.length > 1 && (
                    <span className="st-history-badge">{historyEntries.length - 1}</span>
                  )}
                </button>
              </Tooltip>
              {historyOpen && (
                <div className="st-history-popover" role="menu" aria-label="Edit history timeline">
                  <div className="st-history-head">
                    <span>History</span>
                    <span style={{ fontFamily: "var(--font-mono)", fontSize: 10, color: "var(--text-muted)" }}>
                      {historyIndex} / {historyEntries.length - 1}
                    </span>
                  </div>
                  <div className="st-history-list">
                    {[...historyEntries].map((entry, idx) => {
                      const isActive = idx === historyIndex;
                      const isFuture = idx > historyIndex;
                      const timeStr = new Date(entry.timestamp).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                        second: "2-digit",
                      });
                      return (
                        <button
                          key={entry.id}
                          type="button"
                          role="menuitem"
                          className={cn(
                            "st-history-item",
                            isActive && "st-history-item--active",
                            isFuture && "st-history-item--future"
                          )}
                          onClick={() => {
                            onJumpHistory(idx);
                            setHistoryOpen(false);
                          }}
                        >
                          <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                            {entry.label}
                          </span>
                          <span className="st-history-time">{timeStr}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
          <button
            type="button"
            className="st-reset-link"
            onClick={onReset}
            disabled={!isDirty}
          >
            Reset
          </button>
        </div>
      </div>

      {/* Animated Segmented Icon Tab Bar */}
      <div className="st-tabs" role="tablist" aria-label="Studio tools">
        <div
          className="st-tab-indicator"
          style={{ transform: `translateX(${tabIndex * 100}%)` }}
          aria-hidden="true"
        />
        {(
          [
            { id: "adjust", label: "Adjust", icon: <SlidersIcon size={14} /> },
            { id: "presets", label: "Filters", icon: <PaletteIcon size={14} /> },
            { id: "erase", label: "Cutout", icon: <ScissorsIcon size={14} /> },
            { id: "markup", label: "Markup", icon: <PenIcon size={14} /> },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            className={cn("st-tab", activeTab === tab.id && "st-tab--active")}
            onClick={() => {
              onTabChange(tab.id);
              if (tab.id === "adjust" || tab.id === "presets") onBrushToolChange(null);
              if (tab.id === "erase") onBrushToolChange("erase");
              if (tab.id === "markup") onBrushToolChange("pen");
            }}
          >
            {tab.icon}
            <span>{tab.label}</span>
          </button>
        ))}
      </div>

      {/* Scrollable Studio Body */}
      <div className="st-scroll">
        {hasRasterEdits && (
          <div className="st-banner">
            <span>Edited cutout / brush preview active</span>
            <button type="button" className="scan-cancel-btn" onClick={onRevertRaster}>
              Original
            </button>
          </div>
        )}

        {/* TAB 1: ADJUST */}
        {activeTab === "adjust" && (
          <div key="adjust" className="st-tab-pane">
            <button
              type="button"
              className={cn("st-auto-btn", enhancing && "st-auto-btn--busy")}
              onClick={() => void handleAutoEnhance()}
              disabled={enhancing}
            >
              <SparkleIcon size={15} />
              <span>{enhancing ? "Analyzing tones…" : "Auto Enhance"}</span>
            </button>

            {histPaths && (
              <div className="st-histo-card" aria-label="Live RGB histogram">
                <div className="st-histo-head">
                  <span>Histogram</span>
                  <span style={{ fontFamily: "var(--font-mono)", fontWeight: 500 }}>RGB · Luma</span>
                </div>
                <svg className="st-histo-svg" viewBox="0 0 256 48" preserveAspectRatio="none">
                  <path d={histPaths.r} fill="rgba(239, 68, 68, 0.28)" />
                  <path d={histPaths.g} fill="rgba(16, 185, 129, 0.28)" />
                  <path d={histPaths.b} fill="rgba(59, 130, 246, 0.28)" />
                  <path d={histPaths.l} fill="rgba(120, 119, 113, 0.22)" stroke="var(--text-muted)" strokeWidth="0.8" />
                </svg>
              </div>
            )}

            {/* Light & Exposure Accordion */}
            <div className="st-section">
              <button
                type="button"
                className="st-section-head"
                onClick={() => toggleSection("light")}
                aria-expanded={openSections.light}
              >
                <span className="st-section-head-left">
                  <span>Light &amp; Tone</span>
                  {isSectionModified(LIGHT_KEYS) && <span className="st-section-dot" />}
                </span>
                <span className="st-section-head-right">
                  {isSectionModified(LIGHT_KEYS) && (
                    <span
                      role="button"
                      tabIndex={0}
                      className="st-section-reset"
                      title="Reset Light & Tone"
                      onClick={(e) => {
                        e.stopPropagation();
                        resetSection("Light & Tone", LIGHT_KEYS);
                      }}
                    >
                      <ResetIcon size={12} />
                    </span>
                  )}
                  <span className={cn("st-chevron", openSections.light && "st-chevron--open")}>
                    <ChevronDownIcon size={14} />
                  </span>
                </span>
              </button>
              <div className={cn("st-section-body-wrap", openSections.light && "st-section-body-wrap--open")}>
                <div className="st-section-body-inner">
                  <div className="st-section-body">
                    <StudioSlider label="Exposure" value={recipe.exposure} min={-100} max={100} onChange={(v) => onChange({ ...recipe, exposure: v })} />
                    <StudioSlider label="Brightness" value={recipe.brightness} min={-100} max={100} onChange={(v) => onChange({ ...recipe, brightness: v })} />
                    <StudioSlider label="Contrast" value={recipe.contrast} min={-100} max={100} onChange={(v) => onChange({ ...recipe, contrast: v })} />
                    <StudioSlider label="Highlights" value={recipe.highlights} min={-100} max={100} onChange={(v) => onChange({ ...recipe, highlights: v })} />
                    <StudioSlider label="Shadows" value={recipe.shadows} min={-100} max={100} onChange={(v) => onChange({ ...recipe, shadows: v })} />
                    <StudioSlider label="Whites" value={recipe.whites} min={-100} max={100} onChange={(v) => onChange({ ...recipe, whites: v })} />
                    <StudioSlider label="Blacks" value={recipe.blacks} min={-100} max={100} onChange={(v) => onChange({ ...recipe, blacks: v })} />
                  </div>
                </div>
              </div>
            </div>

            {/* Color Accordion */}
            <div className="st-section">
              <button
                type="button"
                className="st-section-head"
                onClick={() => toggleSection("color")}
                aria-expanded={openSections.color}
              >
                <span className="st-section-head-left">
                  <span>Color</span>
                  {isSectionModified(COLOR_KEYS) && <span className="st-section-dot" />}
                </span>
                <span className="st-section-head-right">
                  {isSectionModified(COLOR_KEYS) && (
                    <span
                      role="button"
                      tabIndex={0}
                      className="st-section-reset"
                      title="Reset Color"
                      onClick={(e) => {
                        e.stopPropagation();
                        resetSection("Color", COLOR_KEYS);
                      }}
                    >
                      <ResetIcon size={12} />
                    </span>
                  )}
                  <span className={cn("st-chevron", openSections.color && "st-chevron--open")}>
                    <ChevronDownIcon size={14} />
                  </span>
                </span>
              </button>
              <div className={cn("st-section-body-wrap", openSections.color && "st-section-body-wrap--open")}>
                <div className="st-section-body-inner">
                  <div className="st-section-body">
                    <StudioSlider
                      label="Temperature"
                      value={recipe.temperature}
                      min={-100}
                      max={100}
                      trackGradient="linear-gradient(90deg, #60a5fa, #eae9e4 50%, #f59e0b)"
                      onChange={(v) => onChange({ ...recipe, temperature: v })}
                    />
                    <StudioSlider
                      label="Tint"
                      value={recipe.tint}
                      min={-100}
                      max={100}
                      trackGradient="linear-gradient(90deg, #34d399, #eae9e4 50%, #e879f9)"
                      onChange={(v) => onChange({ ...recipe, tint: v })}
                    />
                    <StudioSlider label="Vibrance" value={recipe.vibrance} min={-100} max={100} onChange={(v) => onChange({ ...recipe, vibrance: v })} />
                    <StudioSlider label="Saturation" value={recipe.saturation} min={-100} max={100} onChange={(v) => onChange({ ...recipe, saturation: v })} />
                  </div>
                </div>
              </div>
            </div>

            {/* Detail & Film Accordion */}
            <div className="st-section">
              <button
                type="button"
                className="st-section-head"
                onClick={() => toggleSection("detail")}
                aria-expanded={openSections.detail}
              >
                <span className="st-section-head-left">
                  <span>Detail &amp; Film</span>
                  {isSectionModified(DETAIL_KEYS) && <span className="st-section-dot" />}
                </span>
                <span className="st-section-head-right">
                  {isSectionModified(DETAIL_KEYS) && (
                    <span
                      role="button"
                      tabIndex={0}
                      className="st-section-reset"
                      title="Reset Detail & Film"
                      onClick={(e) => {
                        e.stopPropagation();
                        resetSection("Detail & Film", DETAIL_KEYS);
                      }}
                    >
                      <ResetIcon size={12} />
                    </span>
                  )}
                  <span className={cn("st-chevron", openSections.detail && "st-chevron--open")}>
                    <ChevronDownIcon size={14} />
                  </span>
                </span>
              </button>
              <div className={cn("st-section-body-wrap", openSections.detail && "st-section-body-wrap--open")}>
                <div className="st-section-body-inner">
                  <div className="st-section-body">
                    <StudioSlider label="Sharpness" value={recipe.sharpness} min={0} max={100} onChange={(v) => onChange({ ...recipe, sharpness: v })} />
                    <StudioSlider label="Clarity" value={recipe.clarity} min={0} max={100} onChange={(v) => onChange({ ...recipe, clarity: v })} />
                    <StudioSlider label="Vignette" value={recipe.vignette} min={-100} max={100} onChange={(v) => onChange({ ...recipe, vignette: v })} />
                    <StudioSlider label="Film Grain" value={recipe.grain} min={0} max={100} onChange={(v) => onChange({ ...recipe, grain: v })} />
                    <StudioSlider label="Fade" value={recipe.fade} min={0} max={100} onChange={(v) => onChange({ ...recipe, fade: v })} />
                    <StudioSlider label="Soft Blur" value={recipe.blur} min={0} max={100} onChange={(v) => onChange({ ...recipe, blur: v })} />
                    <div className="st-switch-row">
                      <span>Black &amp; White</span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={recipe.blackAndWhite}
                        className={cn("st-switch", recipe.blackAndWhite && "st-switch--on")}
                        onClick={() => onChange({ ...recipe, blackAndWhite: !recipe.blackAndWhite })}
                      >
                        <span className="st-switch-thumb" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Crop Accordion */}
            <div className="st-section">
              <button
                type="button"
                className="st-section-head"
                onClick={() => toggleSection("crop")}
                aria-expanded={openSections.crop}
              >
                <span className="st-section-head-left">
                  <span>Crop &amp; Aspect</span>
                  {isCropModified && <span className="st-section-dot" />}
                </span>
                <span className={cn("st-chevron", openSections.crop && "st-chevron--open")}>
                  <ChevronDownIcon size={14} />
                </span>
              </button>
              <div className={cn("st-section-body-wrap", openSections.crop && "st-section-body-wrap--open")}>
                <div className="st-section-body-inner">
                  <div className="st-section-body">
                    <StudioSlider
                      label="Straighten"
                      value={Number(recipe.straighten.toFixed(1))}
                      min={-45}
                      max={45}
                      step={0.5}
                      unit="°"
                      defaultValue={0}
                      onChange={(v) => onChange({ ...recipe, straighten: v })}
                    />
                    <button
                      type="button"
                      className={cn("outline-btn", cropMode && "filter-chip--active")}
                      style={{ width: "100%", height: 32, fontSize: 12, gap: 6 }}
                      onClick={onToggleCropMode}
                    >
                      <CropIcon size={13} />
                      <span>{cropMode ? "Finish drag crop" : "Interactive drag crop"}</span>
                    </button>
                    <div className="crop-presets">
                      {CROP_PRESETS.map((preset) => {
                        const active =
                          preset.ratio === null
                            ? recipe.cropW > 0.99 && recipe.cropH > 0.99
                            : Math.abs((recipe.cropW * imageAspect) / recipe.cropH - preset.ratio) < 0.03;
                        return (
                          <button
                            key={preset.label}
                            type="button"
                            className={cn("filter-chip", active && "filter-chip--active")}
                            onClick={() => applyCropPreset(preset.label, preset.ratio)}
                          >
                            {preset.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: FILTERS (Live Visual Thumbnails!) */}
        {activeTab === "presets" && (
          <div key="presets" className="st-tab-pane">
            {activePresetObj && activePreset !== "Original" && (
              <div className="st-card" style={{ padding: "10px 12px" }}>
                <StudioSlider
                  label={`${activePreset} Strength`}
                  value={filterStrength}
                  min={0}
                  max={100}
                  unit="%"
                  defaultValue={100}
                  onChange={(pct) => {
                    setFilterStrength(pct);
                    applyPreset(activePresetObj.name, activePresetObj.patch, pct);
                  }}
                />
              </div>
            )}
            <div className="st-filter-grid">
              {COLOR_PRESETS.map((preset) => {
                const filterCss = computeRecipeCssFilter({
                  ...DEFAULT_EDIT_RECIPE,
                  ...preset.patch,
                });
                const active = activePreset === preset.name;
                return (
                  <button
                    key={preset.name}
                    type="button"
                    className={cn("st-filter-card", active && "st-filter-card--active")}
                    onClick={() => {
                      setFilterStrength(100);
                      applyPreset(preset.name, preset.patch, 100);
                    }}
                  >
                    <div className="st-filter-thumb">
                      {previewUrl ? (
                        <img
                          src={previewUrl}
                          alt={preset.name}
                          style={{ filter: filterCss }}
                          draggable={false}
                        />
                      ) : (
                        <div
                          style={{
                            width: "100%",
                            height: "100%",
                            background: "linear-gradient(135deg, #d8b4a0, #7c9db5)",
                            filter: filterCss,
                          }}
                        />
                      )}
                    </div>
                    <div className="st-filter-meta">
                      <span>{preset.name}</span>
                      {active && <span className="st-filter-check" aria-hidden="true" />}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 3: AI CUTOUT & ERASE */}
        {activeTab === "erase" && (
          <div key="erase" className="st-tab-pane">
            <div className="st-card">
              <div className="st-card-title">
                <span className="st-card-title-left">
                  <SparkleIcon size={14} />
                  <span>AI Subject Cutout</span>
                </span>
                {modelStatus?.installed && (
                  <span className="studio-model-badge" style={{ fontSize: 10, color: "var(--text-muted)" }}>
                    <span className="studio-model-dot st-model-status-dot--live" />
                    <span>Offline</span>
                  </span>
                )}
              </div>

              <div className="studio-model-box">
                {modelStatus?.installed ? (
                  <div className="studio-model-row">
                    <span className="studio-model-badge" title={modelStatus.modelPath ?? undefined}>
                      <span className="studio-model-dot studio-model-dot--ready" />
                      <span>
                        {formatModelLabel(modelStatus.modelName)} · {formatMb(modelStatus.sizeBytes)}
                      </span>
                    </span>
                    <button
                      type="button"
                      className="scan-cancel-btn"
                      onClick={() => void handleDeleteModel()}
                      disabled={busy || modelDownloading}
                    >
                      Remove
                    </button>
                  </div>
                ) : modelDownloading ? (
                  <>
                    <div className="studio-model-row">
                      <span className="studio-model-badge">Downloading RMBG-1.4…</span>
                      <span className="editor-slider-val">{modelProgress?.percent ?? 0}%</span>
                    </div>
                    <div className="studio-progress-track">
                      <div
                        className="studio-progress-fill"
                        style={{ width: `${modelProgress?.percent ?? 0}%` }}
                      />
                    </div>
                    {modelProgress && modelProgress.total > 0 && (
                      <span className="studio-note">
                        {formatMb(modelProgress.downloaded)} / {formatMb(modelProgress.total)}
                      </span>
                    )}
                  </>
                ) : (
                  <>
                    <div className="studio-model-row">
                      <span className="studio-model-badge">
                        <span className="studio-model-dot" />
                        <span>Edge-aware fallback</span>
                      </span>
                    </div>
                    <p className="studio-note">
                      Download RMBG-1.4 once for accurate neural cutouts on any photo. Runs 100% locally offline after download.
                    </p>
                    <button
                      type="button"
                      className="outline-btn"
                      style={{ width: "100%", height: 32, fontSize: 12 }}
                      disabled={busy}
                      onClick={() => void handleDownloadModel(false)}
                    >
                      Download AI Model (42 MB)
                    </button>
                    <div className="studio-model-actions">
                      <button
                        type="button"
                        className="studio-model-link"
                        disabled={busy}
                        onClick={() => void handleDownloadModel(true)}
                      >
                        Full precision (168 MB)
                      </button>
                      <button
                        type="button"
                        className="studio-model-link"
                        disabled={busy}
                        onClick={() => void handleImportModel()}
                      >
                        Import .onnx
                      </button>
                    </div>
                  </>
                )}
                {modelError && (
                  <div className="studio-model-error" role="alert">
                    {modelError}
                  </div>
                )}
              </div>

              <div className="st-bg-grid" role="radiogroup" aria-label="Replacement background">
                {BG_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={bgOpts.backgroundMode === opt.id}
                    className={cn(
                      "st-bg-option",
                      bgOpts.backgroundMode === opt.id && "st-bg-option--active"
                    )}
                    onClick={() => setBgOpts({ ...bgOpts, backgroundMode: opt.id })}
                  >
                    <span
                      className={cn("st-bg-swatch", opt.swatchClass)}
                      style={opt.background ? { background: opt.background } : undefined}
                    />
                    <span>{opt.label}</span>
                  </button>
                ))}
              </div>

              {!modelStatus?.installed && (
                <StudioSlider
                  label="Tolerance"
                  value={bgOpts.tolerance}
                  min={8}
                  max={95}
                  defaultValue={26}
                  onChange={(v) => setBgOpts({ ...bgOpts, tolerance: v })}
                />
              )}
              <StudioSlider
                label="Edge Feather"
                value={bgOpts.feather}
                min={0}
                max={10}
                unit="px"
                defaultValue={2}
                onChange={(v) => setBgOpts({ ...bgOpts, feather: v })}
              />

              <button
                type="button"
                className={cn("st-auto-btn", busy && "st-auto-btn--busy")}
                disabled={busy || modelDownloading}
                onClick={() => void onRunBgRemove(bgOpts)}
              >
                <ScissorsIcon size={14} />
                <span>
                  {busy
                    ? modelStatus?.installed
                      ? "Running AI cutout…"
                      : "Processing…"
                    : "Remove background"}
                </span>
              </button>
            </div>

            <div className="st-card">
              <div className="st-card-title">
                <span className="st-card-title-left">
                  <EraserIcon size={14} />
                  <span>Magic Eraser &amp; Blur</span>
                </span>
                {lamaStatus?.installed && (
                  <span className="studio-model-badge" style={{ fontSize: 10, color: "var(--text-muted)" }}>
                    <span className="studio-model-dot st-model-status-dot--live" />
                    <span>LaMa AI</span>
                  </span>
                )}
              </div>

              <div className="studio-model-box">
                {lamaStatus?.installed ? (
                  <div className="studio-model-row">
                    <span className="studio-model-badge" title={lamaStatus.modelPath ?? undefined}>
                      <span className="studio-model-dot studio-model-dot--ready" />
                      <span>LaMa Neural Eraser · {formatMb(lamaStatus.sizeBytes)}</span>
                    </span>
                    <button
                      type="button"
                      className="scan-cancel-btn"
                      onClick={() => void handleDeleteLama()}
                      disabled={busy || lamaDownloading}
                    >
                      Remove
                    </button>
                  </div>
                ) : lamaDownloading ? (
                  <>
                    <div className="studio-model-row">
                      <span className="studio-model-badge">Downloading LaMa AI…</span>
                      <span className="editor-slider-val">{lamaProgress?.percent ?? 0}%</span>
                    </div>
                    <div className="studio-progress-track">
                      <div
                        className="studio-progress-fill"
                        style={{ width: `${lamaProgress?.percent ?? 0}%` }}
                      />
                    </div>
                    {lamaProgress && lamaProgress.total > 0 && (
                      <span className="studio-note">
                        {formatMb(lamaProgress.downloaded)} / {formatMb(lamaProgress.total)}
                      </span>
                    )}
                  </>
                ) : (
                  <>
                    <p className="studio-note">
                      Optional neural inpainting (LaMa) removes large objects cleanly offline. Local patch fill stays active otherwise.
                    </p>
                    <div className="studio-model-actions">
                      <button
                        type="button"
                        className="outline-btn"
                        style={{ height: 28, fontSize: 11, flex: 1 }}
                        disabled={busy}
                        onClick={() => void handleDownloadLama()}
                      >
                        Download LaMa (198 MB)
                      </button>
                      <button
                        type="button"
                        className="studio-model-link"
                        disabled={busy}
                        onClick={() => void handleImportLama()}
                      >
                        Import .onnx
                      </button>
                    </div>
                  </>
                )}
                {lamaError && (
                  <div className="studio-model-error" role="alert">
                    {lamaError}
                  </div>
                )}
              </div>

              <div className="st-seg">
                <button
                  type="button"
                  className={cn("st-seg-btn", brushTool === "erase" && "st-seg-btn--active")}
                  onClick={() => onBrushToolChange("erase")}
                >
                  <EraserIcon size={13} />
                  <span>Eraser</span>
                </button>
                <button
                  type="button"
                  className={cn("st-seg-btn", brushTool === "blur" && "st-seg-btn--active")}
                  onClick={() => onBrushToolChange("blur")}
                >
                  <BlurDropIcon size={13} />
                  <span>Blur</span>
                </button>
              </div>
              <div className="st-brush-preview" aria-hidden="true">
                <div
                  className="st-brush-ring"
                  style={{
                    width: `${Math.max(10, Math.min(48, brushSize * 0.55))}px`,
                    height: `${Math.max(10, Math.min(48, brushSize * 0.55))}px`,
                  }}
                />
              </div>
              <StudioSlider
                label="Brush Size"
                value={brushSize}
                min={6}
                max={96}
                unit="px"
                defaultValue={26}
                onChange={onBrushSizeChange}
              />
              <div style={{ display: "flex", gap: 6 }}>
                <button
                  type="button"
                  className="secondary-btn"
                  style={{ flex: 1, marginTop: 0, height: 32, fontSize: 12 }}
                  disabled={busy || strokes.length === 0}
                  onClick={() =>
                    void (brushTool === "blur" ? onRunBrushBlur() : onRunBrushErase())
                  }
                >
                  {brushTool === "blur" ? "Apply blur" : "Apply erase"}
                </button>
                <button
                  type="button"
                  className="outline-btn"
                  style={{ height: 32, fontSize: 12 }}
                  disabled={strokes.length === 0}
                  onClick={onClearStrokes}
                >
                  Clear
                </button>
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: MARKUP */}
        {activeTab === "markup" && (
          <div key="markup" className="st-tab-pane">
            <div className="st-card">
              <div className="st-card-title">
                <span className="st-card-title-left">
                  <PenIcon size={14} />
                  <span>Annotate &amp; Markup</span>
                </span>
              </div>
              <div className="st-seg st-seg--4">
                {(["pen", "highlighter", "arrow", "rect"] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    className={cn("st-seg-btn", brushTool === t && "st-seg-btn--active")}
                    onClick={() => onBrushToolChange(t)}
                  >
                    {t === "pen" ? "Pen" : t === "highlighter" ? "Glow" : t === "arrow" ? "Arrow" : "Box"}
                  </button>
                ))}
              </div>
              <div className="swatch-row" style={{ paddingTop: 2 }}>
                {MARKUP_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    className={cn("st-swatch", markupColor === c && "st-swatch--active")}
                    style={{ background: c }}
                    onClick={() => onMarkupColorChange(c)}
                    aria-label={`Select color ${c}`}
                  />
                ))}
              </div>
              <div className="st-brush-preview" aria-hidden="true">
                <div
                  style={{
                    width: "66%",
                    height: `${Math.max(2, Math.min(20, brushSize * 0.25))}px`,
                    borderRadius: 999,
                    background: markupColor,
                    opacity: brushTool === "highlighter" ? 0.45 : 1,
                    transition: "height 90ms var(--ease-fluent)",
                  }}
                />
              </div>
              <StudioSlider
                label="Stroke Size"
                value={brushSize}
                min={6}
                max={64}
                unit="px"
                defaultValue={26}
                onChange={onBrushSizeChange}
              />
              <div style={{ display: "flex", gap: 6 }}>
                <button
                  type="button"
                  className="outline-btn"
                  style={{ flex: 1, height: 32, fontSize: 12 }}
                  disabled={markups.length === 0}
                  onClick={onUndoMarkup}
                >
                  Undo
                </button>
                <button
                  type="button"
                  className="outline-btn"
                  style={{ flex: 1, height: 32, fontSize: 12 }}
                  disabled={markups.length === 0}
                  onClick={onClearMarkups}
                >
                  Clear
                </button>
              </div>
              <button
                type="button"
                className="st-auto-btn"
                disabled={markups.length === 0}
                onClick={() => void onSaveMarkupPng()}
              >
                <span>Flatten &amp; preview markup</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Pinned Glassmorphic Export Dock */}
      <div className="st-footer">
        <div className="st-format-seg" role="radiogroup" aria-label="Export format">
          {(["jpeg", "png", "webp"] as const).map((fmt) => (
            <button
              key={fmt}
              type="button"
              role="radio"
              aria-checked={exportFormat === fmt}
              className={cn("st-seg-btn", exportFormat === fmt && "st-seg-btn--active")}
              onClick={() => setExportFormat(fmt)}
            >
              {fmt === "jpeg" ? "JPEG" : fmt === "png" ? "PNG" : "WebP"}
            </button>
          ))}
        </div>

        {exportFormat === "jpeg" && (
          <StudioSlider
            label="Quality"
            value={quality}
            min={50}
            max={100}
            unit="%"
            defaultValue={90}
            onChange={setQuality}
          />
        )}

        <div className="st-export-actions">
          {onSaveRecipe && (
            <Tooltip label="Save adjustments (non-destructive)" placement="top">
              <button
                type="button"
                className="outline-btn"
                style={{ height: 36, padding: "0 11px", fontSize: 12 }}
                onClick={onSaveRecipe}
              >
                Save
              </button>
            </Tooltip>
          )}
          <button
            type="button"
            className="st-export-btn"
            onClick={() => void handleExport()}
            disabled={exporting}
          >
            <DownloadIcon size={15} />
            <span>{exporting ? "Exporting…" : "Export copy"}</span>
          </button>
        </div>
      </div>
    </aside>
  );
}
