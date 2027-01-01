import { useEffect, useRef } from "react";
import { BrushStroke } from "@/types";

export type ActiveCanvasTool = "erase" | "blur" | "pen" | "highlighter" | "arrow" | "rect";

export interface MarkupItem {
  tool: "pen" | "highlighter" | "arrow" | "rect";
  color: string;
  size: number; // px relative to rendered size
  points: Array<[number, number]>; // normalized 0..1
}

interface BrushOverlayProps {
  imageRect: { left: number; top: number; width: number; height: number };
  tool: ActiveCanvasTool;
  brushRadiusPx: number;
  color: string;
  strokes: BrushStroke[];
  markups: MarkupItem[];
  onAddStroke: (stroke: BrushStroke) => void;
  onAddMarkup: (markup: MarkupItem) => void;
}

export function BrushOverlay({
  imageRect,
  tool,
  brushRadiusPx,
  color,
  strokes,
  markups,
  onAddStroke,
  onAddMarkup,
}: BrushOverlayProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const currentPtsRef = useRef<Array<[number, number]>>([]);
  const isDrawingRef = useRef(false);

  const renderAll = (previewPts?: Array<[number, number]>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const w = Math.max(1, Math.round(imageRect.width));
    const h = Math.max(1, Math.round(imageRect.height));
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    // Draw committed markup annotations
    const drawMarkup = (m: MarkupItem) => {
      if (m.points.length === 0) return;
      ctx.save();
      ctx.strokeStyle = m.color;
      ctx.fillStyle = m.color;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.lineWidth = m.tool === "highlighter" ? m.size * 2.4 : m.size;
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
        const head = Math.max(10, m.size * 3);
        ctx.beginPath();
        ctx.moveTo(x2, y2);
        ctx.lineTo(x2 - head * Math.cos(angle - Math.PI / 6), y2 - head * Math.sin(angle - Math.PI / 6));
        ctx.moveTo(x2, y2);
        ctx.lineTo(x2 - head * Math.cos(angle + Math.PI / 6), y2 - head * Math.sin(angle + Math.PI / 6));
        ctx.stroke();
      }
      ctx.restore();
    };

    for (const m of markups) drawMarkup(m);

    // Draw erase / blur mask strokes
    const scale = Math.max(w, h);
    const drawMaskStroke = (s: BrushStroke, isBlur: boolean) => {
      if (s.points.length === 0) return;
      ctx.save();
      ctx.strokeStyle = isBlur ? "rgba(64, 140, 240, 0.45)" : "rgba(230, 68, 68, 0.48)";
      ctx.fillStyle = isBlur ? "rgba(64, 140, 240, 0.45)" : "rgba(230, 68, 68, 0.48)";
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      const r = Math.max(2, s.radius * scale);
      if (s.points.length === 1) {
        ctx.beginPath();
        ctx.arc(s.points[0][0] * w, s.points[0][1] * h, r, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.lineWidth = r * 2;
        ctx.beginPath();
        s.points.forEach(([nx, ny], i) => {
          if (i === 0) ctx.moveTo(nx * w, ny * h);
          else ctx.lineTo(nx * w, ny * h);
        });
        ctx.stroke();
      }
      ctx.restore();
    };

    for (const s of strokes) drawMaskStroke(s, tool === "blur");

    if (previewPts && previewPts.length > 0) {
      if (tool === "erase" || tool === "blur") {
        drawMaskStroke(
          { points: previewPts, radius: brushRadiusPx / Math.max(imageRect.width, imageRect.height, 1) },
          tool === "blur"
        );
      } else {
        drawMarkup({
          tool,
          color,
          size: Math.max(2, brushRadiusPx * 0.25),
          points: previewPts,
        });
      }
    }
  };

  useEffect(() => {
    renderAll();
  });

  const toNorm = (event: React.PointerEvent): [number, number] => {
    const rect = canvasRef.current!.getBoundingClientRect();
    return [
      Math.max(0, Math.min(1, (event.clientX - rect.left) / Math.max(rect.width, 1))),
      Math.max(0, Math.min(1, (event.clientY - rect.top) / Math.max(rect.height, 1))),
    ];
  };

  return (
    <canvas
      ref={canvasRef}
      className="brush-overlay-canvas"
      style={{
        left: imageRect.left,
        top: imageRect.top,
        width: imageRect.width,
        height: imageRect.height,
      }}
      onPointerDown={(e) => {
        e.stopPropagation();
        e.preventDefault();
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        isDrawingRef.current = true;
        currentPtsRef.current = [toNorm(e)];
        renderAll(currentPtsRef.current);
      }}
      onPointerMove={(e) => {
        if (!isDrawingRef.current) return;
        e.stopPropagation();
        const pt = toNorm(e);
        if (tool === "rect" || tool === "arrow") {
          currentPtsRef.current = [currentPtsRef.current[0], pt];
        } else {
          currentPtsRef.current = [...currentPtsRef.current, pt];
        }
        renderAll(currentPtsRef.current);
      }}
      onPointerUp={(e) => {
        if (!isDrawingRef.current) return;
        e.stopPropagation();
        isDrawingRef.current = false;
        const pts = currentPtsRef.current;
        currentPtsRef.current = [];
        if (pts.length === 0) return;

        if (tool === "erase" || tool === "blur") {
          onAddStroke({
            points: pts,
            radius: brushRadiusPx / Math.max(imageRect.width, imageRect.height, 1),
          });
        } else {
          onAddMarkup({
            tool,
            color,
            size: Math.max(2, brushRadiusPx * 0.25),
            points: pts,
          });
        }
      }}
      onPointerCancel={() => {
        isDrawingRef.current = false;
        currentPtsRef.current = [];
      }}
      onDoubleClick={(e) => e.stopPropagation()}
    />
  );
}
