/* Custom inline SVG icons — zero external icon libraries.
 * Consistent stroke weight (1.5), rounded caps/joins, 20x20 viewBox.
 * Visual language matches the Photos reference UI.
 */

interface IconProps {
  size?: number;
  className?: string;
}

const baseProps = (size: number, className?: string) => ({
  width: size,
  height: size,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.6,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  className,
  "aria-hidden": true,
});

/** Modern Windows 11 Fluent brand mark for Photos */
export function BrandMarkIcon({ size = 20, className }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="photosWinGrad" x1="2" y1="2" x2="22" y2="22" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#38bdf8" />
          <stop offset="65%" stopColor="#2563eb" />
          <stop offset="100%" stopColor="#4f46e5" />
        </linearGradient>
      </defs>
      <rect x="1.5" y="1.5" width="21" height="21" rx="5.5" fill="url(#photosWinGrad)" />
      <circle cx="8" cy="8.2" r="2.2" fill="#fffbeb" />
      <path d="M10.5 21 16 11.4 22.5 21Z" fill="rgba(224,242,254,0.72)" />
      <path d="M1.5 21 9.5 11.8 18 21Z" fill="#ffffff" />
      <rect x="1.5" y="1.5" width="21" height="21" rx="5.5" stroke="rgba(255,255,255,0.4)" strokeWidth="0.9" />
    </svg>
  );
}

export function HomeIcon({ size = 20, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <path d="M4.2 10.6 12 4.2l7.8 6.4v7.6a1.8 1.8 0 0 1-1.8 1.8H6a1.8 1.8 0 0 1-1.8-1.8v-7.6Z" fill="currentColor" fillOpacity="0.09" />
      <path d="M9.5 20v-5.2a1.1 1.1 0 0 1 1.1-1.1h2.8a1.1 1.1 0 0 1 1.1 1.1V20" />
    </svg>
  );
}

export function HeartIcon({ size = 20, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <path d="M12 19.2s-6.8-4.2-8.25-8.35A4.6 4.6 0 0 1 12 6.85a4.6 4.6 0 0 1 8.25 4C18.8 15 12 19.2 12 19.2Z" fill="currentColor" fillOpacity="0.09" />
    </svg>
  );
}

export function LayersIcon({ size = 20, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <path d="M12 4.2 3.8 8.5 12 12.8l8.2-4.3L12 4.2Z" fill="currentColor" fillOpacity="0.12" />
      <path d="m3.8 12.5 8.2 4.3 8.2-4.3" />
      <path d="m3.8 16.3 8.2 4.2 8.2-4.2" opacity="0.72" />
    </svg>
  );
}

export function PersonIcon({ size = 20, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <circle cx="12" cy="8.1" r="3.45" fill="currentColor" fillOpacity="0.12" />
      <path d="M5.2 19.4c.55-3.45 3.35-5.6 6.8-5.6s6.25 2.15 6.8 5.6" fill="currentColor" fillOpacity="0.07" />
    </svg>
  );
}

export function PinIcon({ size = 20, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <path d="M12 20.4s6.3-5.3 6.3-10.5a6.3 6.3 0 1 0-12.6 0c0 5.2 6.3 10.5 6.3 10.5Z" fill="currentColor" fillOpacity="0.09" />
      <circle cx="12" cy="9.9" r="2.25" fill="currentColor" fillOpacity="0.18" />
    </svg>
  );
}

export function FolderIcon({ size = 20, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <path d="M3.8 7.8A2 2 0 0 1 5.8 5.8h3.7l2 2.2h6.7a2 2 0 0 1 2 2v7.6a2 2 0 0 1-2 2H5.8a2 2 0 0 1-2-2V7.8Z" fill="currentColor" fillOpacity="0.09" />
      <path d="M3.8 10.6h16.4" opacity="0.45" />
    </svg>
  );
}

export function CommandIcon({ size = 18, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <path d="M18 3a3 3 0 0 0-3 3v12a3 3 0 0 0 3 3 3 3 0 0 0 3-3 3 3 0 0 0-3-3H6a3 3 0 0 0-3 3 3 3 0 0 0 3 3 3 3 0 0 0 3-3V6a3 3 0 0 0-3-3 3 3 0 0 0-3 3 3 3 0 0 0 3 3h12a3 3 0 0 0 3-3 3 3 0 0 0-3-3Z" />
    </svg>
  );
}

export function SettingsIcon({ size = 20, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.2 15a1.55 1.55 0 0 0 .3 1.7l.05.06a1.85 1.85 0 1 1-2.62 2.62l-.06-.05a1.55 1.55 0 0 0-1.7-.3 1.55 1.55 0 0 0-.94 1.42v.17a1.85 1.85 0 1 1-3.7 0v-.09a1.55 1.55 0 0 0-1-1.42 1.55 1.55 0 0 0-1.7.3l-.06.05a1.85 1.85 0 1 1-2.62-2.62l.05-.06a1.55 1.55 0 0 0 .3-1.7 1.55 1.55 0 0 0-1.42-.94h-.17a1.85 1.85 0 1 1 0-3.7h.09a1.55 1.55 0 0 0 1.42-1 1.55 1.55 0 0 0-.3-1.7l-.05-.06a1.85 1.85 0 1 1 2.62-2.62l.06.05a1.55 1.55 0 0 0 1.7.3h.07a1.55 1.55 0 0 0 .94-1.42v-.17a1.85 1.85 0 1 1 3.7 0v.09a1.55 1.55 0 0 0 .94 1.42 1.55 1.55 0 0 0 1.7-.3l.06-.05a1.85 1.85 0 1 1 2.62 2.62l-.05.06a1.55 1.55 0 0 0-.3 1.7v.07a1.55 1.55 0 0 0 1.42.94h.17a1.85 1.85 0 1 1 0 3.7h-.09a1.55 1.55 0 0 0-1.42.94Z" />
    </svg>
  );
}

export function SearchIcon({ size = 16, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)} strokeWidth={1.7}>
      <circle cx="11" cy="11" r="6.4" />
      <path d="m15.8 15.8 4.2 4.2" />
    </svg>
  );
}

export function GridIcon({ size = 18, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <rect x="4" y="4" width="6.5" height="6.5" rx="1.4" />
      <rect x="13.5" y="4" width="6.5" height="6.5" rx="1.4" />
      <rect x="4" y="13.5" width="6.5" height="6.5" rx="1.4" />
      <rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.4" />
    </svg>
  );
}

export function ListIcon({ size = 18, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <path d="M8.5 6.5h11.5" />
      <path d="M8.5 12h11.5" />
      <path d="M8.5 17.5h11.5" />
      <circle cx="4.5" cy="6.5" r="0.9" fill="currentColor" stroke="none" />
      <circle cx="4.5" cy="12" r="0.9" fill="currentColor" stroke="none" />
      <circle cx="4.5" cy="17.5" r="0.9" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function SortFilterIcon({ size = 18, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <path d="M4 7.5h13" />
      <path d="M4 12h9.5" />
      <path d="M4 16.5h6" />
      <path d="M17.5 12.2v5.6" />
      <path d="M15 15.6l2.5 2.4 2.5-2.4" />
    </svg>
  );
}

export function PlusIcon({ size = 18, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)} strokeWidth={1.85}>
      <path d="M12 5.5v13" />
      <path d="M5.5 12h13" />
    </svg>
  );
}

export function CloseIcon({ size = 16, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)} strokeWidth={1.6}>
      <path d="M6.5 6.5 17.5 17.5" />
      <path d="M17.5 6.5 6.5 17.5" />
    </svg>
  );
}

export function CheckIcon({ size = 14, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)} strokeWidth={2}>
      <path d="m5 12.5 4.2 4.2L19 7" />
    </svg>
  );
}

export function SunIcon({ size = 15, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 3.5v2" />
      <path d="M12 18.5v2" />
      <path d="M3.5 12h2" />
      <path d="M18.5 12h2" />
      <path d="m6 6 1.4 1.4" />
      <path d="m16.6 16.6 1.4 1.4" />
      <path d="m18 6-1.4 1.4" />
      <path d="m7.4 16.6-1.4 1.4" />
    </svg>
  );
}

export function MoonIcon({ size = 15, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <path d="M19.2 14.5A7.6 7.6 0 0 1 9.5 4.8a7.8 7.8 0 1 0 9.7 9.7Z" />
    </svg>
  );
}

export function MonitorIcon({ size = 15, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <rect x="3.5" y="4.5" width="17" height="11.5" rx="1.6" />
      <path d="M9 19.5h6" />
      <path d="M12 16v3.5" />
    </svg>
  );
}

/* Native-style window control icons (10x10 feel inside 12px viewBox) */
export function WinMinimizeIcon() {
  return (
    <svg width="11" height="11" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.15" aria-hidden="true">
      <path d="M1.5 6h9" />
    </svg>
  );
}

export function WinMaximizeIcon() {
  return (
    <svg width="11" height="11" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.15" aria-hidden="true">
      <rect x="1.8" y="1.8" width="8.4" height="8.4" rx="0.6" />
    </svg>
  );
}

export function WinRestoreIcon() {
  return (
    <svg width="11" height="11" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.15" aria-hidden="true">
      <rect x="1.8" y="3.4" width="6.8" height="6.8" rx="0.6" />
      <path d="M3.6 3.4V2.1a.5.5 0 0 1 .5-.5h5.8a.5.5 0 0 1 .5.5v5.8a.5.5 0 0 1-.5.5H8.6" />
    </svg>
  );
}

export function WinCloseIcon() {
  return (
    <svg width="11" height="11" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.15" strokeLinecap="round" aria-hidden="true">
      <path d="M2 2l8 8" />
      <path d="M10 2l-8 8" />
    </svg>
  );
}

/* Phase 2 — Viewer & Metadata icons */
export function ZoomInIcon({ size = 17, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <circle cx="11" cy="11" r="6.4" />
      <path d="m15.8 15.8 4.2 4.2" />
      <path d="M11 8.4v5.2" />
      <path d="M8.4 11h5.2" />
    </svg>
  );
}

export function ZoomOutIcon({ size = 17, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <circle cx="11" cy="11" r="6.4" />
      <path d="m15.8 15.8 4.2 4.2" />
      <path d="M8.4 11h5.2" />
    </svg>
  );
}

export function FitScreenIcon({ size = 17, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <path d="M4 9V5.5A1.5 1.5 0 0 1 5.5 4H9" />
      <path d="M15 4h3.5A1.5 1.5 0 0 1 20 5.5V9" />
      <path d="M20 15v3.5a1.5 1.5 0 0 1-1.5 1.5H15" />
      <path d="M9 20H5.5A1.5 1.5 0 0 1 4 18.5V15" />
    </svg>
  );
}

export function RotateLeftIcon({ size = 17, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <path d="M7.2 8.2A6.6 6.6 0 1 1 5.4 13" />
      <path d="M5.2 4.8v4h4" />
    </svg>
  );
}

export function RotateRightIcon({ size = 17, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <path d="M16.8 8.2A6.6 6.6 0 1 0 18.6 13" />
      <path d="M18.8 4.8v4h-4" />
    </svg>
  );
}

export function FlipHorizontalIcon({ size = 17, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <path d="M12 3.5v17" strokeDasharray="2 2.5" />
      <path d="M9 7.5 4.2 17h4.8V7.5Z" />
      <path d="M15 7.5 19.8 17H15V7.5Z" />
    </svg>
  );
}

export function FlipVerticalIcon({ size = 17, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <path d="M3.5 12h17" strokeDasharray="2 2.5" />
      <path d="M7.5 9 17 4.2V9H7.5Z" />
      <path d="M7.5 15 17 19.8V15H7.5Z" />
    </svg>
  );
}

export function FullscreenIcon({ size = 17, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <path d="M4 9V4h5" />
      <path d="M20 9V4h-5" />
      <path d="M4 15v5h5" />
      <path d="M20 15v5h-5" />
    </svg>
  );
}

export function ExitFullscreenIcon({ size = 17, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <path d="M9 4v5H4" />
      <path d="M15 4v5h5" />
      <path d="M9 20v-5H4" />
      <path d="M15 20v-5h5" />
    </svg>
  );
}

export function ChevronLeftIcon({ size = 20, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <path d="m14.5 5.5-6 6.5 6 6.5" />
    </svg>
  );
}

export function ChevronRightIcon({ size = 20, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <path d="m9.5 5.5 6 6.5-6 6.5" />
    </svg>
  );
}

export function InfoIcon({ size = 17, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <circle cx="12" cy="12" r="8" />
      <path d="M12 11.2v4.6" />
      <circle cx="12" cy="8.2" r="0.8" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function ArrowLeftIcon({ size = 17, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <path d="M19 12H5" />
      <path d="m11 6-6 6 6 6" />
    </svg>
  );
}

export function WarningIcon({ size = 16, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <path d="M12 4.2 3.8 18.8a1.1 1.1 0 0 0 .95 1.7h14.5a1.1 1.1 0 0 0 .95-1.7L12 4.2Z" />
      <path d="M12 10v4" />
      <circle cx="12" cy="16.8" r="0.7" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function FitWidthIcon({ size = 17, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <path d="M4 5.5v13" />
      <path d="M20 5.5v13" />
      <path d="M7.5 12h9" />
      <path d="m10 9.5-2.5 2.5L10 14.5" />
      <path d="m14 9.5 2.5 2.5L14 14.5" />
    </svg>
  );
}

export function FitHeightIcon({ size = 17, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <path d="M5.5 4h13" />
      <path d="M5.5 20h13" />
      <path d="M12 7.5v9" />
      <path d="m9.5 10 2.5-2.5L14.5 10" />
      <path d="m9.5 14 2.5 2.5L14.5 14" />
    </svg>
  );
}

/* Phase 3 — Library & Folders icons */
export function RefreshIcon({ size = 16, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <path d="M20 12a8 8 0 1 1-2.34-5.66L20 8.5" />
      <path d="M20 4.2v4.3h-4.3" />
    </svg>
  );
}

export function TrashIcon({ size = 16, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <path d="M4.5 7h15" />
      <path d="M9.5 7V5a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1v2" />
      <path d="M7.2 7l.7 12a1.4 1.4 0 0 0 1.4 1.3h5.4a1.4 1.4 0 0 0 1.4-1.3L16.8 7" />
    </svg>
  );
}

export function ImageIcon({ size = 16, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <rect x="3.5" y="4.5" width="17" height="15" rx="2" />
      <circle cx="9" cy="9.5" r="1.4" />
      <path d="m4.5 17 4.8-4.8a1.2 1.2 0 0 1 1.7 0l2.8 2.8 2.2-2.2a1.2 1.2 0 0 1 1.7 0L20.5 15.6" />
    </svg>
  );
}

/* Phase 4 — Organization & File Ops icons */
export function HeartFilledIcon({ size = 16, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)} fill="currentColor" stroke="currentColor">
      <path d="M12 19.4s-7-4.35-8.4-8.55A4.65 4.65 0 0 1 12 6.8a4.65 4.65 0 0 1 8.4 4.05C19 15.05 12 19.4 12 19.4Z" />
    </svg>
  );
}

export function CopyIcon({ size = 15, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <rect x="8.5" y="8.5" width="11" height="11" rx="2" />
      <path d="M5.5 15.5h-.8A1.7 1.7 0 0 1 3 13.8V5.2a1.7 1.7 0 0 1 1.7-1.7h8.6A1.7 1.7 0 0 1 15 5.2v.8" />
    </svg>
  );
}

export function EditIcon({ size = 15, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <path d="M4.5 19.5h3.2l10.2-10.2a1.6 1.6 0 0 0 0-2.2l-1-1a1.6 1.6 0 0 0-2.2 0L4.5 16.3v3.2Z" />
      <path d="m13.5 7.3 3.2 3.2" />
    </svg>
  );
}

export function FolderOpenIcon({ size = 15, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <path d="M3.5 17.5V7.2a1.6 1.6 0 0 1 1.6-1.6h4.2l1.8 2h6.8a1.6 1.6 0 0 1 1.6 1.6v1.3" />
      <path d="M3.5 17.5 6 11.4a1.2 1.2 0 0 1 1.1-.8h13a1 1 0 0 1 .95 1.35l-2 5.4a1.4 1.4 0 0 1-1.3.95H4.8a1.3 1.3 0 0 1-1.3-1.8Z" />
    </svg>
  );
}

/* Phase 5 — Editor, Compare, Slideshow & Duplicates icons */
export function SlidersIcon({ size = 16, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <path d="M4 7h10" />
      <path d="M18 7h2" />
      <circle cx="16" cy="7" r="2" />
      <path d="M4 12h4" />
      <path d="M12 12h8" />
      <circle cx="10" cy="12" r="2" />
      <path d="M4 17h12" />
      <circle cx="18" cy="17" r="2" />
    </svg>
  );
}

export function PlayIcon({ size = 16, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)} fill="currentColor" stroke="none">
      <path d="M8 5.6v12.8L18.5 12 8 5.6Z" />
    </svg>
  );
}

export function PauseIcon({ size = 16, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)} fill="currentColor" stroke="none">
      <rect x="7" y="5.5" width="3.6" height="13" rx="1" />
      <rect x="13.4" y="5.5" width="3.6" height="13" rx="1" />
    </svg>
  );
}

export function CompareIcon({ size = 16, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <rect x="3.5" y="5" width="7" height="14" rx="1.4" />
      <rect x="13.5" y="5" width="7" height="14" rx="1.4" />
      <path d="M12 3v18" strokeDasharray="2 2.2" />
    </svg>
  );
}

export function UndoIcon({ size = 15, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <path d="M8 7H4.5v3.5" />
      <path d="M4.5 10.5A7.5 7.5 0 1 1 6 16.5" />
    </svg>
  );
}

export function RedoIcon({ size = 15, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <path d="M16 7h3.5v3.5" />
      <path d="M19.5 10.5A7.5 7.5 0 1 0 18 16.5" />
    </svg>
  );
}

export function DownloadIcon({ size = 15, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <path d="M12 4v11" />
      <path d="m7.5 11.2 4.5 4.3 4.5-4.3" />
      <path d="M5 19.5h14" />
    </svg>
  );
}

export function DuplicateIcon({ size = 16, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <rect x="3.5" y="3.5" width="11.5" height="11.5" rx="2" />
      <path d="M9 19.5h8.5a2 2 0 0 0 2-2V9" />
    </svg>
  );
}

/* High-impact actions: Filmstrip, Wallpaper, Print */
export function FilmstripIcon({ size = 16, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="M3 15h18" />
      <path d="M8.5 15v4" />
      <path d="M15.5 15v4" />
    </svg>
  );
}

export function WallpaperIcon({ size = 15, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <rect x="3" y="4.5" width="18" height="12" rx="1.8" />
      <path d="M8.5 19.5h7" />
      <path d="M12 16.5v3" />
      <path d="m6.5 14 3.2-3.4 2.6 2.5 2.4-2.2 2.8 3.1" />
    </svg>
  );
}

export function PrintIcon({ size = 15, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <path d="M7 8V4h10v4" />
      <rect x="4" y="8" width="16" height="8" rx="1.8" />
      <rect x="7" y="13.5" width="10" height="6.5" rx="0.8" fill="var(--bg-elevated)" />
    </svg>
  );
}

export function CropIcon({ size = 15, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <path d="M6.5 3.5v13a1 1 0 0 0 1 1h13" />
      <path d="M3.5 6.5h13a1 1 0 0 1 1 1v13" />
    </svg>
  );
}

export function TextScanIcon({ size = 16, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <path d="M4 8V5.5A1.5 1.5 0 0 1 5.5 4H8" />
      <path d="M16 4h2.5A1.5 1.5 0 0 1 20 5.5V8" />
      <path d="M20 16v2.5a1.5 1.5 0 0 1-1.5 1.5H16" />
      <path d="M8 20H5.5A1.5 1.5 0 0 1 4 18.5V16" />
      <path d="M8 9.5h8" />
      <path d="M12 9.5V16" />
    </svg>
  );
}

/* Pro Studio & Fluent UI bespoke icons */
export function SparkleIcon({ size = 15, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <path d="M12 3.5c.6 4 2.4 5.8 6.5 6.5-4.1.7-5.9 2.5-6.5 6.5-.6-4-2.4-5.8-6.5-6.5 4.1-.7 5.9-2.5 6.5-6.5Z" />
      <path d="M18.5 16c.2 1.3.7 1.8 2 2-1.3.2-1.8.7-2 2-.2-1.3-.7-1.8-2-2 1.3-.2 1.8-.7 2-2Z" />
    </svg>
  );
}

export function PaletteIcon({ size = 15, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <path d="M12 3.5a8.5 8.5 0 0 0 0 17c1.4 0 2.2-.9 2.2-2 0-.6-.2-1.1-.5-1.5-.3-.4-.4-.9-.1-1.4.3-.5.9-.7 1.5-.7h1.4a4 4 0 0 0 4-4c0-4.1-3.8-7.4-8.5-7.4Z" />
      <circle cx="8.5" cy="9.5" r="1" fill="currentColor" stroke="none" />
      <circle cx="12.5" cy="7.5" r="1" fill="currentColor" stroke="none" />
      <circle cx="16" cy="10" r="1" fill="currentColor" stroke="none" />
      <circle cx="7.8" cy="13.5" r="1" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function ScissorsIcon({ size = 15, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <circle cx="6.5" cy="7" r="2.5" />
      <circle cx="6.5" cy="17" r="2.5" />
      <path d="M8.5 8.5 19.5 18" />
      <path d="M8.5 15.5 19.5 6" />
    </svg>
  );
}

export function PenIcon({ size = 15, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <path d="M16.5 3.8a2.1 2.1 0 0 1 3 3L8.2 18.1l-4.2 1.1 1.1-4.2L16.5 3.8Z" />
      <path d="m14.8 5.5 3.7 3.7" />
    </svg>
  );
}

export function ChevronDownIcon({ size = 14, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <path d="m6.5 9.5 5.5 5.5 5.5-5.5" />
    </svg>
  );
}

export function EyeIcon({ size = 15, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z" />
      <circle cx="12" cy="12" r="2.6" />
    </svg>
  );
}

export function EraserIcon({ size = 15, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <path d="m7.5 20-4.2-4.2a2 2 0 0 1 0-2.8L12.8 3.5a2 2 0 0 1 2.8 0l4.9 4.9a2 2 0 0 1 0 2.8L12 20H7.5Z" />
      <path d="m9.5 7 7.5 7.5" />
      <path d="M12 20h8.5" />
    </svg>
  );
}

export function BlurDropIcon({ size = 15, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <path d="M12 3.5S6.5 10 6.5 14a5.5 5.5 0 0 0 11 0c0-4-5.5-10.5-5.5-10.5Z" />
      <path d="M9.5 14.5a2.6 2.6 0 0 0 2.5 2.4" opacity="0.6" />
    </svg>
  );
}

export function ResetIcon({ size = 13, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3L4.5 9" />
      <path d="M4.5 4.8V9h4.2" />
    </svg>
  );
}

export function HistoryIcon({ size = 14, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <path d="M3.8 12a8.2 8.2 0 1 0 2.4-5.8L3.8 8.6" />
      <path d="M3.8 4.6v4h4" />
      <path d="M12 7.8v4.4l2.8 1.6" />
    </svg>
  );
}

export function PanelLeftIcon({ size = 18, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <rect x="3.5" y="4.5" width="17" height="15" rx="2.5" />
      <path d="M9.5 4.5v15" />
    </svg>
  );
}

export function PopoutIcon({ size = 15, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <path d="M14 4h6v6" />
      <path d="M20 4 11 13" />
      <path d="M18 13v5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h5" />
    </svg>
  );
}

export function CameraFrameIcon({ size = 15, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <path d="M4 8.5A2 2 0 0 1 6 6.5h2l1.4-2h5.2l1.4 2h2a2 2 0 0 1 2 2v8.5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8.5Z" />
      <circle cx="12" cy="12.5" r="3.2" />
    </svg>
  );
}

export function ExternalEditIcon({ size = 15, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <rect x="3.5" y="4.5" width="17" height="15" rx="2.5" />
      <path d="m10 14 5.5-5.5a1.4 1.4 0 0 1 2 2L12 16l-2.8.8.8-2.8Z" />
    </svg>
  );
}

export function MoreDotsIcon({ size = 16, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)} fill="currentColor" stroke="none">
      <circle cx="5.5" cy="12" r="1.5" />
      <circle cx="12" cy="12" r="1.5" />
      <circle cx="18.5" cy="12" r="1.5" />
    </svg>
  );
}
