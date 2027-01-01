import { CopyIcon } from "@/components/Icons";
import { HistogramCanvas } from "@/features/metadata/HistogramCanvas";
import { HistogramData, ImageInspection, OcrResult } from "@/types";

interface MetadataPanelProps {
  inspection: ImageInspection | null;
  histogram: HistogramData | null;
  histogramLoading: boolean;
  ocrResult?: OcrResult | null;
  ocrLoading?: boolean;
  onRunOcr?: () => void;
  onCopyText?: (text: string) => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(2)} MB`;
  return `${(mb / 1024).toFixed(2)} GB`;
}

function formatIsoDate(value: string | null): string | null {
  if (!value) return null;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleString();
}

function Row({ label, value }: { label: string; value: string | number | null | undefined }) {
  if (value === null || value === undefined || value === "") return null;
  return (
    <div className="metadata-row">
      <span className="metadata-key">{label}</span>
      <span className="metadata-val">{String(value)}</span>
    </div>
  );
}

export function MetadataPanel({
  inspection,
  histogram,
  histogramLoading,
  ocrResult,
  ocrLoading,
  onRunOcr,
  onCopyText,
}: MetadataPanelProps) {
  if (!inspection) {
    return (
      <aside className="metadata-panel" aria-label="Image information">
        <div className="metadata-panel-title">Information</div>
        <div className="metadata-row">
          <span className="metadata-key">Inspecting metadata…</span>
        </div>
      </aside>
    );
  }

  const { file, format, image, exif } = inspection;
  const hasExif = Boolean(
    exif.cameraMake ||
      exif.cameraModel ||
      exif.lensModel ||
      exif.iso ||
      exif.aperture ||
      exif.shutterSpeed ||
      exif.focalLength ||
      exif.dateTaken ||
      exif.gpsLatitude !== null
  );

  return (
    <aside className="metadata-panel" aria-label="Image information">
      <div className="metadata-panel-title">Information</div>

      {format.extensionMismatch && (
        <div className="metadata-warning">
          Extension <strong>.{file.extension}</strong> does not match detected content signature (
          <strong>{format.descriptor.label}</strong>). Decoded by magic bytes.
        </div>
      )}

      <div className="metadata-group">
        <div className="metadata-group-label">Histogram</div>
        {histogram ? (
          <>
            <HistogramCanvas data={histogram} />
            <Row label="Samples" value={histogram.samplePixels.toLocaleString()} />
          </>
        ) : (
          <div className="metadata-row">
            <span className="metadata-key">
              {histogramLoading ? "Computing histogram…" : "Unavailable for this format"}
            </span>
          </div>
        )}
      </div>

      {onRunOcr && !inspection.isVideo && (
        <div className="metadata-group">
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", paddingBottom: 4, borderBottom: "1px solid var(--border-subtle)" }}>
            <span style={{ fontSize: "var(--text-xs)", fontWeight: 500, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--text-muted)" }}>
              Text in Image (OCR)
            </span>
            {ocrResult?.text && onCopyText && (
              <button
                type="button"
                className="scan-cancel-btn"
                style={{ display: "inline-flex", alignItems: "center", gap: 4 }}
                onClick={() => onCopyText(ocrResult.text)}
              >
                <CopyIcon size={11} />
                Copy
              </button>
            )}
          </div>
          {ocrLoading ? (
            <div className="metadata-row">
              <span className="metadata-key">Scanning text offline…</span>
            </div>
          ) : ocrResult ? (
            ocrResult.text ? (
              <textarea
                className="ocr-box"
                readOnly
                value={ocrResult.text}
                aria-label="Extracted text from image"
              />
            ) : (
              <div className="metadata-row">
                <span className="metadata-key">No text detected ({ocrResult.language})</span>
              </div>
            )
          ) : (
            <button type="button" className="outline-btn" style={{ height: 30, fontSize: 12 }} onClick={onRunOcr}>
              Extract text (offline)
            </button>
          )}
        </div>
      )}

      <div className="metadata-group">
        <div className="metadata-group-label">File</div>
        <Row label="Name" value={file.fileName} />
        <Row label="Format" value={format.descriptor.label} />
        <Row label="Detected by" value={format.detectedBy.replace("_", " ")} />
        <Row label="MIME" value={format.descriptor.mimeType} />
        <Row label="Size" value={formatBytes(file.sizeBytes)} />
        <Row label="Path" value={file.fullPath} />
        <Row label="Created" value={formatIsoDate(file.createdAt)} />
        <Row label="Modified" value={formatIsoDate(file.modifiedAt)} />
      </div>

      {image && (
        <div className="metadata-group">
          <div className="metadata-group-label">Image</div>
          <Row label="Dimensions" value={`${image.width} × ${image.height} px`} />
          <Row
            label="Megapixels"
            value={`${((image.width * image.height) / 1_000_000).toFixed(2)} MP`}
          />
          <Row label="Color space" value={image.colorSpace} />
          <Row label="Bit depth" value={`${image.bitDepth}-bit`} />
          <Row label="Alpha" value={image.hasAlpha ? "Yes" : "No"} />
          <Row label="EXIF Orientation" value={exif.orientation ?? 1} />
        </div>
      )}

      {hasExif && (
        <div className="metadata-group">
          <div className="metadata-group-label">Camera / EXIF</div>
          <Row label="Date taken" value={exif.dateTaken} />
          <Row label="Make" value={exif.cameraMake} />
          <Row label="Model" value={exif.cameraModel} />
          <Row label="Lens" value={exif.lensModel} />
          <Row label="ISO" value={exif.iso} />
          <Row label="Aperture" value={exif.aperture} />
          <Row label="Shutter" value={exif.shutterSpeed} />
          <Row label="Focal length" value={exif.focalLength} />
          <Row label="Color space" value={exif.colorSpace} />
          {exif.gpsLatitude !== null && exif.gpsLongitude !== null && (
            <Row
              label="GPS"
              value={`${exif.gpsLatitude.toFixed(6)}, ${exif.gpsLongitude.toFixed(6)}`}
            />
          )}
        </div>
      )}
    </aside>
  );
}
