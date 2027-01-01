import { useEffect, useRef } from "react";
import { HistogramData } from "@/types";

interface HistogramCanvasProps {
  data: HistogramData;
}

export function HistogramCanvas({ data }: HistogramCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const width = canvas.clientWidth || 270;
    const height = canvas.clientHeight || 92;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const max = Math.max(data.maxValue, 1);

    const drawChannel = (bins: number[], fill: string, stroke: string) => {
      ctx.beginPath();
      ctx.moveTo(0, height);
      for (let i = 0; i < 256; i++) {
        const x = (i / 255) * width;
        // Soft square-root compression makes shadows & highlights both readable
        const norm = Math.sqrt(bins[i] / max);
        const y = height - norm * (height - 6);
        ctx.lineTo(x, y);
      }
      ctx.lineTo(width, height);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1;
      ctx.stroke();
    };

    ctx.globalCompositeOperation = "source-over";
    drawChannel(data.luminance, "rgba(130, 130, 124, 0.22)", "rgba(130, 130, 124, 0.5)");
    drawChannel(data.red, "rgba(220, 76, 68, 0.28)", "rgba(220, 76, 68, 0.65)");
    drawChannel(data.green, "rgba(62, 168, 98, 0.28)", "rgba(62, 168, 98, 0.65)");
    drawChannel(data.blue, "rgba(68, 124, 224, 0.28)", "rgba(68, 124, 224, 0.65)");
  }, [data]);

  return (
    <canvas
      ref={canvasRef}
      className="histogram-canvas"
      aria-label="RGB and luminance histogram"
    />
  );
}
