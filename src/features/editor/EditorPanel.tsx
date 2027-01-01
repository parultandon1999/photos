import { useEffect, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { CropIcon, DownloadIcon, RedoIcon, UndoIcon } from "@/components/Icons";
import { Tooltip } from "@/components/Tooltip";
import { ActiveCanvasTool, MarkupItem } from "@/features/editor/BrushOverlay";
import {
  autoEnhanceImage,
  deleteBgModel,
  downloadBgModel,
  exportEditedImage,
  getBgModelStatus,
  importBgModel,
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
} from "@/types";
import { cn } from "@/utils/cn";

export type StudioTab = "adjust" | "presets" | "erase" | "markup";

interface EditorPanelProps {
  sourcePath: string;
  fileName: string;
  orientation: number | null;
  recipe: EditRecipe;
  canUndo: boolean;
  canRedo: boolean;
  onChange: (next: EditRecipe) => void;
  onUndo: () => void;
  onRedo: () => void;
  onReset: () => void;
  onSaveRecipe?: () => void;
  onToast: (message: string) => void;
  imageAspect?: number;
  cropMode: boolean;
  onToggleCropMode: () => void;
  // Pro studio canvas actions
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

const ADJUST_SLIDERS: Array<{
  group: string;
  items: Array<{
    key: keyof Pick<
      EditRecipe,
      | "exposure"
      | "brightness"
      | "contrast"
      | "highlights"
      | "shadows"
      | "whites"
      | "blacks"
      | "saturation"
      | "vibrance"
      | "temperature"
      | "tint"
      | "sharpness"
      | "clarity"
      | "vignette"
      | "grain"
      | "fade"
      | "blur"
    >;
    label: string;
    min: number;
    max: number;
  }>;
}> = [
  {
    group: "Light & Tone",
    items: [
      { key: "exposure", label: "Exposure", min: -100, max: 100 },
      { key: "brightness", label: "Brightness", min: -100, max: 100 },
      { key: "contrast", label: "Contrast", min: -100, max: 100 },
      { key: "highlights", label: "Highlights", min: -100, max: 100 },
      { key: "shadows", label: "Shadows", min: -100, max: 100 },
      { key: "whites", label: "Whites", min: -100, max: 100 },
      { key: "blacks", label: "Blacks", min: -100, max: 100 },
    ],
  },
  {
    group: "Color",
    items: [
      { key: "saturation", label: "Saturation", min: -100, max: 100 },
      { key: "vibrance", label: "Vibrance", min: -100, max: 100 },
      { key: "temperature", label: "Temperature", min: -100, max: 100 },
      { key: "tint", label: "Tint", min: -100, max: 100 },
    ],
  },
  {
    group: "Detail & Film",
    items: [
      { key: "sharpness", label: "Sharpness", min: 0, max: 100 },
      { key: "clarity", label: "Clarity", min: 0, max: 100 },
      { key: "vignette", label: "Vignette", min: -100, max: 100 },
      { key: "grain", label: "Film Grain", min: 0, max: 100 },
      { key: "fade", label: "Fade", min: 0, max: 100 },
      { key: "blur", label: "Soft Blur", min: 0, max: 100 },
    ],
  },
];

const CROP_PRESETS: Array<{ label: string; ratio: number | null }> = [
  { label: "Full", ratio: null },
  { label: "1:1", ratio: 1 },
  { label: "4:3", ratio: 4 / 3 },
  { label: "3:2", ratio: 3 / 2 },
  { label: "16:9", ratio: 16 / 9 },
];

const COLOR_PRESETS: Array<{ name: string; swatch: string; patch: Partial<EditRecipe> }> = [
  { name: "Original", swatch: "#d4d3cc", patch: { ...DEFAULT_EDIT_RECIPE } },
  { name: "Vivid", swatch: "#e06d53", patch: { contrast: 18, vibrance: 32, saturation: 10, clarity: 15, sharpness: 15 } },
  { name: "Warm Film", swatch: "#c9966b", patch: { temperature: 22, contrast: 10, fade: 18, grain: 22, vignette: -20 } },
  { name: "Cool Fade", swatch: "#7c9db5", patch: { temperature: -20, fade: 24, contrast: -6, highlights: -14, shadows: 14 } },
  { name: "Portra Soft", swatch: "#d8b4a0", patch: { exposure: 8, temperature: 10, contrast: -8, vibrance: 16, fade: 14, shadows: 18 } },
  { name: "Golden Hour", swatch: "#dca346", patch: { temperature: 32, tint: 6, exposure: 6, vibrance: 24, vignette: -18 } },
  { name: "Editorial", swatch: "#8a867c", patch: { saturation: -26, contrast: 18, clarity: 22, fade: 10, vignette: -24 } },
  { name: "B&W Classic", swatch: "#686868", patch: { blackAndWhite: true, contrast: 22, clarity: 18, grain: 14 } },
  { name: "Noir", swatch: "#262624", patch: { blackAndWhite: true, contrast: 48, shadows: -28, vignette: -42, grain: 20 } },
  { name: "Dreamy", swatch: "#c5b5cf", patch: { blur: 18, fade: 22, exposure: 8, temperature: 8, vignette: -14 } },
];

const MARKUP_COLORS = ["#ef4444", "#f59e0b", "#10b981", "#3b82f6", "#171715", "#ffffff"];

export function computeRecipeCssFilter(recipe: EditRecipe): string {
  const bright = Math.max(
    0.1,
    1 + (recipe.brightness / 100) * 0.65 + (recipe.exposure / 100) * 0.85 + (recipe.shadows / 100) * 0.14
  );
  const contrast = Math.max(0.1, 1 + (recipe.contrast / 100) * 0.85 + (recipe.clarity / 100) * 0.18 - (recipe.fade / 100) * 0.2);
  const sat = recipe.blackAndWhite ? 0 : Math.max(0, 1 + recipe.saturation / 100 + (recipe.vibrance / 100) * 0.55);
  const sepia = recipe.temperature > 0 ? (recipe.temperature / 100) * 0.35 : 0;
  const hue = recipe.tint * 0.3 + (recipe.temperature < 0 ? recipe.temperature * 0.18 : 0);
  const blurPx = recipe.blur > 0.5 ? (recipe.blur / 100) * 8 : 0;

  return `brightness(${bright.toFixed(3)}) contrast(${contrast.toFixed(3)}) saturate(${sat.toFixed(3)}) sepia(${sepia.toFixed(3)}) hue-rotate(${hue.toFixed(1)}deg)${blurPx > 0 ? ` blur(${blurPx.toFixed(1)}px)` : ""}`;
}

export function EditorPanel({
  sourcePath,
  fileName,
  orientation,
  recipe,
  canUndo,
  canRedo,
  onChange,
  onUndo,
  onRedo,
  onReset,
  onSaveRecipe,
  onToast,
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
  const [activePreset, setActivePreset] = useState<string>("Original");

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

    if (!isTauriEnvironment()) return;
    let unlisten: (() => void) | undefined;
    void listen<BgModelDownloadProgress>("ai:model-progress", (event) => {
      if (active) setModelProgress(event.payload);
    }).then((fn) => {
      unlisten = fn;
    });

    return () => {
      active = false;
      if (unlisten) unlisten();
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
    setModelProgress({ downloaded: 0, total: fullPrecision ? 176_153_355 : 44_403_226, percent: 0 });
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

  const applyCropPreset = (targetRatio: number | null) => {
    if (targetRatio === null) {
      onChange({ ...recipe, cropX: 0, cropY: 0, cropW: 1, cropH: 1 });
      return;
    }
    const baseRatio = Math.max(0.2, imageAspect);
    if (baseRatio > targetRatio) {
      const cropW = targetRatio / baseRatio;
      onChange({ ...recipe, cropX: (1 - cropW) / 2, cropY: 0, cropW, cropH: 1 });
    } else {
      const cropH = baseRatio / targetRatio;
      onChange({ ...recipe, cropX: 0, cropY: (1 - cropH) / 2, cropW: 1, cropH });
    }
  };

  const handleAutoEnhance = async () => {
    try {
      const sug = await autoEnhanceImage(sourcePath, orientation);
      onChange({
        ...recipe,
        exposure: sug.exposure,
        contrast: sug.contrast,
        highlights: sug.highlights,
        shadows: sug.shadows,
        vibrance: sug.vibrance,
        sharpness: sug.sharpness,
      });
      setActivePreset("Auto");
      onToast("Applied Auto Enhance");
    } catch (err) {
      onToast(String(err));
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

  const isDirty = JSON.stringify(recipe) !== JSON.stringify(DEFAULT_EDIT_RECIPE) || hasRasterEdits;

  return (
    <aside className="editor-panel" aria-label="Pro Editing Studio">
      <div className="editor-header">
        <span className="metadata-panel-title">Studio</span>
        <div className="editor-header-actions">
          <Tooltip label="Undo">
            <button type="button" className="viewer-ctrl-btn" onClick={onUndo} disabled={!canUndo} aria-label="Undo edit">
              <UndoIcon size={15} />
            </button>
          </Tooltip>
          <Tooltip label="Redo">
            <button type="button" className="viewer-ctrl-btn" onClick={onRedo} disabled={!canRedo} aria-label="Redo edit">
              <RedoIcon size={15} />
            </button>
          </Tooltip>
          <button type="button" className="scan-cancel-btn" onClick={onReset} disabled={!isDirty}>
            Reset
          </button>
        </div>
      </div>

      <div className="studio-tabs" role="tablist">
        {(["adjust", "presets", "erase", "markup"] as StudioTab[]).map((tab) => (
          <button
            key={tab}
            type="button"
            role="tab"
            aria-selected={activeTab === tab}
            className={cn("studio-tab", activeTab === tab && "studio-tab--active")}
            onClick={() => {
              onTabChange(tab);
              if (tab === "adjust" || tab === "presets") onBrushToolChange(null);
              if (tab === "erase") onBrushToolChange("erase");
              if (tab === "markup") onBrushToolChange("pen");
            }}
          >
            {tab === "adjust" ? "Adjust" : tab === "presets" ? "Presets" : tab === "erase" ? "Erase/BG" : "Markup"}
          </button>
        ))}
      </div>

      {hasRasterEdits && (
        <div className="studio-card" style={{ padding: "8px 10px", flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <span className="studio-note" style={{ color: "var(--text-primary)" }}>
            Edited preview active
          </span>
          <button type="button" className="scan-cancel-btn" onClick={onRevertRaster}>
            Original
          </button>
        </div>
      )}

      {activeTab === "adjust" && (
        <>
          <button
            type="button"
            className="outline-btn"
            style={{ width: "100%", height: 32, fontSize: 12 }}
            onClick={() => void handleAutoEnhance()}
          >
            Auto Enhance
          </button>

          {ADJUST_SLIDERS.map((section) => (
            <div key={section.group} className="metadata-group">
              <div className="metadata-group-label">{section.group}</div>
              <div className="editor-slider-group">
                {section.items.map((s) => (
                  <div key={s.key} className="editor-slider-row">
                    <div className="editor-slider-label-row">
                      <span className="editor-slider-name">{s.label}</span>
                      <span className="editor-slider-val">{recipe[s.key]}</span>
                    </div>
                    <input
                      type="range"
                      className="range-slider"
                      min={s.min}
                      max={s.max}
                      step={1}
                      value={recipe[s.key]}
                      onChange={(e) => onChange({ ...recipe, [s.key]: Number(e.target.value) })}
                      aria-label={s.label}
                    />
                  </div>
                ))}
              </div>
              {section.group === "Detail & Film" && (
                <label style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 12, color: "var(--text-secondary)", marginTop: 4 }}>
                  <input
                    type="checkbox"
                    checked={recipe.blackAndWhite}
                    onChange={(e) => onChange({ ...recipe, blackAndWhite: e.target.checked })}
                  />
                  Black &amp; White monochrome
                </label>
              )}
            </div>
          ))}

          <div className="metadata-group">
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", paddingBottom: 4, borderBottom: "1px solid var(--border-subtle)" }}>
              <span style={{ fontSize: "var(--text-xs)", fontWeight: 500, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--text-muted)" }}>
                Crop
              </span>
              <button
                type="button"
                className={cn("filter-chip", cropMode && "filter-chip--active")}
                style={{ display: "inline-flex", alignItems: "center", gap: 5 }}
                onClick={onToggleCropMode}
              >
                <CropIcon size={12} />
                <span>{cropMode ? "Done" : "Drag crop"}</span>
              </button>
            </div>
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
                    onClick={() => applyCropPreset(preset.ratio)}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>
        </>
      )}

      {activeTab === "presets" && (
        <div className="metadata-group">
          <div className="metadata-group-label">One-Click Looks</div>
          <div className="presets-grid">
            {COLOR_PRESETS.map((preset) => (
              <button
                key={preset.name}
                type="button"
                className={cn("preset-btn", activePreset === preset.name && "preset-btn--active")}
                onClick={() => {
                  setActivePreset(preset.name);
                  onChange({
                    ...DEFAULT_EDIT_RECIPE,
                    rotation: recipe.rotation,
                    flipH: recipe.flipH,
                    flipV: recipe.flipV,
                    cropX: recipe.cropX,
                    cropY: recipe.cropY,
                    cropW: recipe.cropW,
                    cropH: recipe.cropH,
                    ...preset.patch,
                  });
                }}
              >
                <span>{preset.name}</span>
                <span className="preset-swatch" style={{ background: preset.swatch }} />
              </button>
            ))}
          </div>
        </div>
      )}

      {activeTab === "erase" && (
        <>
          <div className="studio-card">
            <div className="metadata-group-label" style={{ borderBottom: "none", paddingBottom: 0 }}>
              Background Remover {modelStatus?.installed ? "(AI · Offline)" : "(Offline)"}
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
                    <span className="studio-model-badge">
                      Downloading RMBG-1.4…
                    </span>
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
                    style={{ width: "100%", height: 30, fontSize: 12 }}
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

            {!modelStatus?.installed && (
              <div className="editor-slider-row">
                <div className="editor-slider-label-row">
                  <span className="editor-slider-name">Tolerance</span>
                  <span className="editor-slider-val">{bgOpts.tolerance}</span>
                </div>
                <input
                  type="range"
                  className="range-slider"
                  min={8}
                  max={95}
                  value={bgOpts.tolerance}
                  onChange={(e) => setBgOpts({ ...bgOpts, tolerance: Number(e.target.value) })}
                />
              </div>
            )}
            <div className="editor-slider-row">
              <div className="editor-slider-label-row">
                <span className="editor-slider-name">Edge Feather</span>
                <span className="editor-slider-val">{bgOpts.feather}px</span>
              </div>
              <input
                type="range"
                className="range-slider"
                min={0}
                max={10}
                value={bgOpts.feather}
                onChange={(e) => setBgOpts({ ...bgOpts, feather: Number(e.target.value) })}
              />
            </div>
            <select
              className="editor-select"
              value={bgOpts.backgroundMode}
              onChange={(e) =>
                setBgOpts({
                  ...bgOpts,
                  backgroundMode: e.target.value as BgRemoveOptions["backgroundMode"],
                })
              }
              aria-label="Replacement background"
            >
              <option value="transparent">Transparent (Cutout PNG)</option>
              <option value="white">Solid White</option>
              <option value="warm">Warm Off-White</option>
              <option value="black">Solid Black</option>
              <option value="blur">Portrait Bokeh Blur</option>
            </select>
            <button
              type="button"
              className="secondary-btn"
              style={{ marginTop: 2, height: 32, fontSize: 12 }}
              disabled={busy || modelDownloading}
              onClick={() => void onRunBgRemove(bgOpts)}
            >
              {busy
                ? modelStatus?.installed
                  ? "Running AI cutout…"
                  : "Processing…"
                : "Remove background"}
            </button>
          </div>

          <div className="studio-card">
            <div className="metadata-group-label" style={{ borderBottom: "none", paddingBottom: 0 }}>
              Brush Eraser &amp; Privacy Blur
            </div>
            <p className="studio-note">
              Paint directly on the image to erase dust, spots, wires, or blur sensitive areas offline.
            </p>
            <div style={{ display: "flex", gap: 6 }}>
              <button
                type="button"
                className={cn("filter-chip", brushTool === "erase" && "filter-chip--active")}
                onClick={() => onBrushToolChange("erase")}
              >
                Object Eraser
              </button>
              <button
                type="button"
                className={cn("filter-chip", brushTool === "blur" && "filter-chip--active")}
                onClick={() => onBrushToolChange("blur")}
              >
                Privacy Blur
              </button>
            </div>
            <div className="editor-slider-row">
              <div className="editor-slider-label-row">
                <span className="editor-slider-name">Brush Size</span>
                <span className="editor-slider-val">{brushSize}px</span>
              </div>
              <input
                type="range"
                className="range-slider"
                min={6}
                max={96}
                value={brushSize}
                onChange={(e) => onBrushSizeChange(Number(e.target.value))}
              />
            </div>
            <div style={{ display: "flex", gap: 6 }}>
              <button
                type="button"
                className="secondary-btn"
                style={{ flex: 1, marginTop: 0, height: 30, fontSize: 12 }}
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
                style={{ height: 30, fontSize: 12 }}
                disabled={strokes.length === 0}
                onClick={onClearStrokes}
              >
                Clear
              </button>
            </div>
          </div>
        </>
      )}

      {activeTab === "markup" && (
        <div className="studio-card">
          <div className="metadata-group-label" style={{ borderBottom: "none", paddingBottom: 0 }}>
            Annotate &amp; Markup
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 5 }}>
            {(["pen", "highlighter", "arrow", "rect"] as const).map((t) => (
              <button
                key={t}
                type="button"
                className={cn("filter-chip", brushTool === t && "filter-chip--active")}
                onClick={() => onBrushToolChange(t)}
              >
                {t === "pen" ? "Pen" : t === "highlighter" ? "Highlight" : t === "arrow" ? "Arrow" : "Box"}
              </button>
            ))}
          </div>
          <div className="swatch-row">
            {MARKUP_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                className={cn("color-swatch", markupColor === c && "color-swatch--active")}
                style={{ background: c }}
                onClick={() => onMarkupColorChange(c)}
                aria-label={`Select color ${c}`}
              />
            ))}
          </div>
          <div className="editor-slider-row">
            <div className="editor-slider-label-row">
              <span className="editor-slider-name">Stroke Size</span>
              <span className="editor-slider-val">{brushSize}px</span>
            </div>
            <input
              type="range"
              className="range-slider"
              min={6}
              max={64}
              value={brushSize}
              onChange={(e) => onBrushSizeChange(Number(e.target.value))}
            />
          </div>
          <div style={{ display: "flex", gap: 6 }}>
            <button type="button" className="outline-btn" style={{ flex: 1, height: 30, fontSize: 12 }} disabled={markups.length === 0} onClick={onUndoMarkup}>
              Undo
            </button>
            <button type="button" className="outline-btn" style={{ flex: 1, height: 30, fontSize: 12 }} disabled={markups.length === 0} onClick={onClearMarkups}>
              Clear
            </button>
          </div>
          <button
            type="button"
            className="secondary-btn"
            style={{ marginTop: 2, height: 32, fontSize: 12 }}
            disabled={markups.length === 0}
            onClick={() => void onSaveMarkupPng()}
          >
            Flatten &amp; preview markup
          </button>
        </div>
      )}

      <div className="editor-footer">
        {onSaveRecipe && (
          <button type="button" className="outline-btn" onClick={onSaveRecipe} style={{ width: "100%", height: 32, fontSize: 12 }}>
            Save adjustments (non-destructive)
          </button>
        )}

        <div className="metadata-group-label" style={{ marginTop: 4 }}>
          Export Copy
        </div>
        <div className="editor-export-row">
          <select
            className="editor-select"
            value={exportFormat}
            onChange={(e) => setExportFormat(e.target.value as "jpeg" | "png" | "webp")}
            aria-label="Export format"
          >
            <option value="jpeg">JPEG</option>
            <option value="png">PNG</option>
            <option value="webp">WebP</option>
          </select>
          {exportFormat === "jpeg" && (
            <div style={{ display: "flex", alignItems: "center", gap: 6, flex: 1 }}>
              <input
                type="range"
                className="range-slider"
                min={50}
                max={100}
                value={quality}
                onChange={(e) => setQuality(Number(e.target.value))}
                aria-label="JPEG quality"
              />
              <span className="range-value" style={{ minWidth: 32 }}>
                {quality}%
              </span>
            </div>
          )}
        </div>

        <button
          type="button"
          className="secondary-btn"
          style={{ width: "100%", marginTop: 4 }}
          onClick={() => void handleExport()}
          disabled={exporting}
        >
          <DownloadIcon size={15} />
          <span>{exporting ? "Exporting…" : "Export image"}</span>
        </button>
      </div>
    </aside>
  );
}
