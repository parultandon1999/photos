import { useState } from "react";
import { CropIcon, DownloadIcon, RedoIcon, UndoIcon } from "@/components/Icons";
import { Tooltip } from "@/components/Tooltip";
import { exportEditedImage, pickExportPath } from "@/services/tauriClient";
import { DEFAULT_EDIT_RECIPE, EditRecipe } from "@/types";
import { cn } from "@/utils/cn";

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
}

const SLIDERS: Array<{
  key: keyof Pick<
    EditRecipe,
    "exposure" | "brightness" | "contrast" | "saturation" | "temperature" | "tint" | "sharpness"
  >;
  label: string;
  min: number;
  max: number;
}> = [
  { key: "exposure", label: "Exposure", min: -100, max: 100 },
  { key: "brightness", label: "Brightness", min: -100, max: 100 },
  { key: "contrast", label: "Contrast", min: -100, max: 100 },
  { key: "saturation", label: "Saturation", min: -100, max: 100 },
  { key: "temperature", label: "Temperature", min: -100, max: 100 },
  { key: "tint", label: "Tint", min: -100, max: 100 },
  { key: "sharpness", label: "Sharpness", min: 0, max: 100 },
];

const CROP_PRESETS: Array<{ label: string; ratio: number | null }> = [
  { label: "Full", ratio: null },
  { label: "1:1", ratio: 1 },
  { label: "4:3", ratio: 4 / 3 },
  { label: "3:2", ratio: 3 / 2 },
  { label: "16:9", ratio: 16 / 9 },
];

export function computeRecipeCssFilter(recipe: EditRecipe): string {
  const bright = Math.max(0.1, 1 + recipe.brightness / 100 * 0.65 + recipe.exposure / 100 * 0.85);
  const contrast = Math.max(0.1, 1 + recipe.contrast / 100 * 0.85);
  const sat = Math.max(0, 1 + recipe.saturation / 100);
  const sepia = recipe.temperature > 0 ? (recipe.temperature / 100) * 0.35 : 0;
  const hue = recipe.tint * 0.3 + (recipe.temperature < 0 ? recipe.temperature * 0.18 : 0);

  return `brightness(${bright.toFixed(3)}) contrast(${contrast.toFixed(3)}) saturate(${sat.toFixed(3)}) sepia(${sepia.toFixed(3)}) hue-rotate(${hue.toFixed(1)}deg)`;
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
}: EditorPanelProps) {
  const [exportFormat, setExportFormat] = useState<"jpeg" | "png" | "webp">("jpeg");
  const [quality, setQuality] = useState(90);
  const [exporting, setExporting] = useState(false);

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

  const isDirty = JSON.stringify(recipe) !== JSON.stringify(DEFAULT_EDIT_RECIPE);

  return (
    <aside className="editor-panel" aria-label="Non-destructive editor">
      <div className="editor-header">
        <span className="metadata-panel-title">Edit</span>
        <div className="editor-header-actions">
          <Tooltip label="Undo">
            <button
              type="button"
              className="viewer-ctrl-btn"
              onClick={onUndo}
              disabled={!canUndo}
              aria-label="Undo edit"
            >
              <UndoIcon size={15} />
            </button>
          </Tooltip>
          <Tooltip label="Redo">
            <button
              type="button"
              className="viewer-ctrl-btn"
              onClick={onRedo}
              disabled={!canRedo}
              aria-label="Redo edit"
            >
              <RedoIcon size={15} />
            </button>
          </Tooltip>
          <button
            type="button"
            className="scan-cancel-btn"
            onClick={onReset}
            disabled={!isDirty}
          >
            Reset
          </button>
        </div>
      </div>

      <div className="metadata-group">
        <div className="metadata-group-label">Light & Color</div>
        <div className="editor-slider-group">
          {SLIDERS.map((s) => (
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
      </div>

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
            <span>{cropMode ? "Done cropping" : "Interactive crop"}</span>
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

      <div className="editor-footer">
        {onSaveRecipe && (
          <button type="button" className="outline-btn" onClick={onSaveRecipe} style={{ width: "100%" }}>
            Save adjustments (non-destructive)
          </button>
        )}

        <div className="metadata-group-label" style={{ marginTop: 6 }}>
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
