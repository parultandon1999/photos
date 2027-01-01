import { ThumbnailImage } from "@/features/gallery/ThumbnailImage";
import { MediaItem } from "@/types";
import { formatBytes, formatShortDate } from "@/utils/formatters";

interface MediaListViewProps {
  items: MediaItem[];
  onOpenItem: (item: MediaItem) => void;
  onContextMenuItem?: (event: React.MouseEvent, item: MediaItem) => void;
}

export function MediaListView({ items, onOpenItem, onContextMenuItem }: MediaListViewProps) {
  return (
    <div className="media-list" role="list" aria-label="Image list">
      <div className="media-list-header">
        <span />
        <span>Name</span>
        <span className="media-list-col-hide-sm">Date</span>
        <span>Dimensions</span>
        <span className="media-list-col-hide-sm">Format</span>
        <span>Size</span>
      </div>

      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          className="media-list-row"
          role="listitem"
          onClick={() => onOpenItem(item)}
          onContextMenu={(e) => {
            if (!onContextMenuItem) return;
            e.preventDefault();
            onContextMenuItem(e, item);
          }}
        >
          <div className="media-list-thumb">
            <ThumbnailImage item={item} />
          </div>
          <span className="media-list-name" title={item.path}>
            {item.fileName}
          </span>
          <span className="media-list-cell media-list-col-hide-sm">
            {formatShortDate(item.dateTaken ?? item.modifiedAt ?? item.addedAt)}
          </span>
          <span className="media-list-cell">
            {item.width && item.height ? `${item.width}×${item.height}` : "—"}
          </span>
          <span className="media-list-cell media-list-col-hide-sm">{item.formatLabel}</span>
          <span className="media-list-cell">{formatBytes(item.sizeBytes)}</span>
        </button>
      ))}
    </div>
  );
}
