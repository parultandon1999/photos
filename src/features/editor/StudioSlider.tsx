import { CSSProperties, useCallback } from "react";
import { cn } from "@/utils/cn";

interface StudioSliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  defaultValue?: number;
  onChange: (value: number) => void;
  /** Optional subtle color spectrum gradient behind the track (e.g. Temperature / Tint) */
  trackGradient?: string;
}

/**
 * Windows 11 / Lightroom-inspired precision slider with center-zero bipolar fill,
 * tactile spring thumb, and double-click to reset to default.
 */
export function StudioSlider({
  label,
  value,
  min,
  max,
  step = 1,
  unit = "",
  defaultValue = 0,
  onChange,
  trackGradient,
}: StudioSliderProps) {
  const isBipolar = min < 0 && max > 0;
  const range = Math.max(1, max - min);
  const pct = Math.max(0, Math.min(100, ((value - min) / range) * 100));
  const zeroPct = Math.max(0, Math.min(100, ((0 - min) / range) * 100));

  const fillLeft = isBipolar ? Math.min(zeroPct, pct) : 0;
  const fillWidth = isBipolar ? Math.abs(pct - zeroPct) : pct;
  const modified = Math.abs(value - defaultValue) > 0.001;

  const handleReset = useCallback(() => {
    if (modified) onChange(defaultValue);
  }, [defaultValue, modified, onChange]);

  const fillStyle: CSSProperties = {
    left: `${fillLeft}%`,
    width: `${fillWidth}%`,
  };

  return (
    <div className={cn("st-slider", modified && "st-slider--modified")}>
      <div className="st-slider-head">
        <button
          type="button"
          className="st-slider-label"
          onDoubleClick={handleReset}
          title={modified ? "Double-click to reset" : undefined}
        >
          <span>{label}</span>
          {modified && <span className="st-slider-dot" aria-hidden="true" />}
        </button>
        <button
          type="button"
          className="st-slider-value"
          onDoubleClick={handleReset}
          title={modified ? "Double-click to reset" : undefined}
        >
          {value > 0 && isBipolar ? `+${value}` : value}
          {unit}
        </button>
      </div>
      <div
        className={cn("st-slider-track-wrap", trackGradient && "st-slider-track-wrap--gradient")}
        onDoubleClick={handleReset}
      >
        <div
          className="st-slider-track"
          style={trackGradient ? { background: trackGradient } : undefined}
        >
          {isBipolar && !trackGradient && (
            <span
              className="st-slider-zero-tick"
              style={{ left: `${zeroPct}%` }}
              aria-hidden="true"
            />
          )}
          {!trackGradient && <div className="st-slider-fill" style={fillStyle} />}
        </div>
        <input
          type="range"
          className="st-slider-input"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          aria-label={label}
        />
      </div>
    </div>
  );
}
