import { useEffect, useRef, useState } from "react";
import { ArrowLeftIcon, FitScreenIcon } from "@/components/Icons";
import { Tooltip } from "@/components/Tooltip";
import {
  decodeImageToBlobUrl,
  inspectImage,
  pickImageFile,
} from "@/services/tauriClient";
import { ImageInspection } from "@/types";
import { formatBytes } from "@/utils/formatters";

interface CompareOverlayProps {
  leftPath: string;
  initialRightPath: string;
  onClose: () => void;
}

interface LoadedSide {
  url: string | null;
  info: ImageInspection | null;
}

export function CompareOverlay({ leftPath, initialRightPath, onClose }: CompareOverlayProps) {
  const [rightPath, setRightPath] = useState(initialRightPath);
  const [left, setLeft] = useState<LoadedSide>({ url: null, info: null });
  const [right, setRight] = useState<LoadedSide>({ url: null, info: null });

  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const dragRef = useRef<{ x: number; y: number; px: number; py: number } | null>(null);

  useEffect(() => {
    let active = true;
    let blobUrl: string | null = null;
    (async () => {
      try {
        const info = await inspectImage(leftPath);
        const url = await decodeImageToBlobUrl(leftPath, info.exif.orientation, 2048);
        if (!active) {
          URL.revokeObjectURL(url);
          return;
        }
        blobUrl = url;
        setLeft({ url, info });
      } catch {
        // ignore
      }
    })();
    return () => {
      active = false;
      if (blobUrl) URL.revokeObjectURL(blobUrl);
    };
  }, [leftPath]);

  useEffect(() => {
    let active = true;
    let blobUrl: string | null = null;
    (async () => {
      try {
        const info = await inspectImage(rightPath);
        const url = await decodeImageToBlobUrl(rightPath, info.exif.orientation, 2048);
        if (!active) {
          URL.revokeObjectURL(url);
          return;
        }
        blobUrl = url;
        setRight({ url, info });
      } catch {
        // ignore
      }
    })();
    return () => {
      active = false;
      if (blobUrl) URL.revokeObjectURL(blobUrl);
    };
  }, [rightPath]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "0") {
        setZoom(1);
        setPan({ x: 0, y: 0 });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15;
    setZoom((prev) => Math.max(0.2, Math.min(10, prev * factor)));
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragRef.current = { x: e.clientX, y: e.clientY, px: pan.x, py: pan.y };
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!dragRef.current) return;
    setPan({
      x: dragRef.current.px + (e.clientX - dragRef.current.x),
      y: dragRef.current.py + (e.clientY - dragRef.current.y),
    });
  };

  const handlePointerUp = () => {
    dragRef.current = null;
  };

  const transform = `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`;

  const renderPane = (side: LoadedSide, label: string) => (
    <div className="compare-pane">
      <div
        className="compare-stage"
        onWheel={handleWheel}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
      >
        {side.url ? (
          <img
            src={side.url}
            alt={label}
            draggable={false}
            style={{
              maxWidth: "92%",
              maxHeight: "92%",
              objectFit: "contain",
              transform,
              transformOrigin: "center center",
              userSelect: "none",
            }}
          />
        ) : (
          <div className="viewer-spinner" />
        )}
      </div>
      <div className="compare-meta-bar">
        <span className="compare-meta-name">{side.info?.file.fileName ?? label}</span>
        <span className="compare-meta-specs">
          {side.info?.image ? `${side.info.image.width}×${side.info.image.height}` : "—"} ·{" "}
          {side.info ? formatBytes(side.info.file.sizeBytes) : "—"} ·{" "}
          {side.info?.format.descriptor.label ?? ""}
        </span>
      </div>
    </div>
  );

  return (
    <div className="compare-overlay" role="dialog" aria-label="Compare images side by side">
      <div className="viewer-topbar">
        <div className="viewer-topbar-left">
          <Tooltip label="Exit comparison (Esc)">
            <button type="button" className="icon-btn" onClick={onClose} aria-label="Close comparison">
              <ArrowLeftIcon size={17} />
            </button>
          </Tooltip>
          <span className="viewer-filename">Compare — Synchronized Zoom & Pan</span>
          <span className="viewer-badge">{Math.round(zoom * 100)}%</span>
        </div>

        <div className="viewer-topbar-right">
          <button
            type="button"
            className="outline-btn"
            style={{ height: 30, fontSize: 12 }}
            onClick={() => {
              void pickImageFile().then((picked) => {
                if (picked) setRightPath(picked);
              });
            }}
          >
            Choose right image…
          </button>
          <Tooltip label="Reset zoom (0)">
            <button
              type="button"
              className="icon-btn"
              onClick={() => {
                setZoom(1);
                setPan({ x: 0, y: 0 });
              }}
              aria-label="Reset comparison zoom"
            >
              <FitScreenIcon size={16} />
            </button>
          </Tooltip>
        </div>
      </div>

      <div className="compare-panes">
        {renderPane(left, "Left")}
        {renderPane(right, "Right")}
      </div>
    </div>
  );
}
