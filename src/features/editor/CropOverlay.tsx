import { useRef } from "react";
import { EditRecipe } from "@/types";

interface CropOverlayProps {
  imageRect: { left: number; top: number; width: number; height: number };
  recipe: EditRecipe;
  onChange: (next: EditRecipe) => void;
}

type HandleKind = "move" | "nw" | "ne" | "sw" | "se" | "n" | "s" | "w" | "e";

const MIN_SIZE = 0.06;

export function CropOverlay({ imageRect, recipe, onChange }: CropOverlayProps) {
  const dragRef = useRef<{
    kind: HandleKind;
    startX: number;
    startY: number;
    x: number;
    y: number;
    w: number;
    h: number;
  } | null>(null);

  const startDrag = (kind: HandleKind) => (event: React.PointerEvent) => {
    event.stopPropagation();
    event.preventDefault();
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    dragRef.current = {
      kind,
      startX: event.clientX,
      startY: event.clientY,
      x: recipe.cropX,
      y: recipe.cropY,
      w: recipe.cropW,
      h: recipe.cropH,
    };
  };

  const handleMove = (event: React.PointerEvent) => {
    const d = dragRef.current;
    if (!d || imageRect.width <= 0 || imageRect.height <= 0) return;
    event.stopPropagation();

    const dx = (event.clientX - d.startX) / imageRect.width;
    const dy = (event.clientY - d.startY) / imageRect.height;

    let nx = d.x;
    let ny = d.y;
    let nw = d.w;
    let nh = d.h;

    switch (d.kind) {
      case "move":
        nx = Math.max(0, Math.min(1 - d.w, d.x + dx));
        ny = Math.max(0, Math.min(1 - d.h, d.y + dy));
        break;
      case "nw": {
        const right = d.x + d.w;
        const bottom = d.y + d.h;
        nx = Math.max(0, Math.min(right - MIN_SIZE, d.x + dx));
        ny = Math.max(0, Math.min(bottom - MIN_SIZE, d.y + dy));
        nw = right - nx;
        nh = bottom - ny;
        break;
      }
      case "ne": {
        const bottom = d.y + d.h;
        ny = Math.max(0, Math.min(bottom - MIN_SIZE, d.y + dy));
        nw = Math.max(MIN_SIZE, Math.min(1 - d.x, d.w + dx));
        nh = bottom - ny;
        break;
      }
      case "sw": {
        const right = d.x + d.w;
        nx = Math.max(0, Math.min(right - MIN_SIZE, d.x + dx));
        nw = right - nx;
        nh = Math.max(MIN_SIZE, Math.min(1 - d.y, d.h + dy));
        break;
      }
      case "se":
        nw = Math.max(MIN_SIZE, Math.min(1 - d.x, d.w + dx));
        nh = Math.max(MIN_SIZE, Math.min(1 - d.y, d.h + dy));
        break;
      case "n": {
        const bottom = d.y + d.h;
        ny = Math.max(0, Math.min(bottom - MIN_SIZE, d.y + dy));
        nh = bottom - ny;
        break;
      }
      case "s":
        nh = Math.max(MIN_SIZE, Math.min(1 - d.y, d.h + dy));
        break;
      case "w": {
        const right = d.x + d.w;
        nx = Math.max(0, Math.min(right - MIN_SIZE, d.x + dx));
        nw = right - nx;
        break;
      }
      case "e":
        nw = Math.max(MIN_SIZE, Math.min(1 - d.x, d.w + dx));
        break;
    }

    onChange({ ...recipe, cropX: nx, cropY: ny, cropW: nw, cropH: nh });
  };

  const endDrag = () => {
    dragRef.current = null;
  };

  const left = imageRect.left + recipe.cropX * imageRect.width;
  const top = imageRect.top + recipe.cropY * imageRect.height;
  const width = recipe.cropW * imageRect.width;
  const height = recipe.cropH * imageRect.height;

  const handles: HandleKind[] = ["nw", "ne", "sw", "se", "n", "s", "w", "e"];

  return (
    <div
      className="crop-overlay"
      onPointerMove={handleMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onPointerDown={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
    >
      <div
        className="crop-box"
        style={{ left, top, width, height }}
        onPointerDown={startDrag("move")}
        aria-label="Draggable crop region"
      >
        <div className="crop-grid" />
        {handles.map((h) => (
          <div
            key={h}
            className={`crop-handle crop-handle--${h}`}
            onPointerDown={startDrag(h)}
          />
        ))}
      </div>
    </div>
  );
}
