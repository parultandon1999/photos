import {
  WinCloseIcon,
  WinMaximizeIcon,
  WinMinimizeIcon,
  WinRestoreIcon,
} from "@/components/Icons";
import { useWindowControls } from "@/hooks/useWindowControls";

interface TitleBarProps {
  title?: string;
}

export function TitleBar({ title = "Photos" }: TitleBarProps) {
  const { isMaximized, minimize, toggleMaximize, close } = useWindowControls();

  return (
    <header className="titlebar" data-tauri-drag-region>
      <div className="titlebar-brand" data-tauri-drag-region>
        <span className="titlebar-title">{title}</span>
      </div>

      <div className="titlebar-controls">
        <button
          type="button"
          className="win-ctrl-btn"
          onClick={minimize}
          aria-label="Minimize window"
          tabIndex={-1}
        >
          <WinMinimizeIcon />
        </button>
        <button
          type="button"
          className="win-ctrl-btn"
          onClick={toggleMaximize}
          aria-label={isMaximized ? "Restore window" : "Maximize window"}
          tabIndex={-1}
        >
          {isMaximized ? <WinRestoreIcon /> : <WinMaximizeIcon />}
        </button>
        <button
          type="button"
          className="win-ctrl-btn win-ctrl-btn--close"
          onClick={close}
          aria-label="Close window"
          tabIndex={-1}
        >
          <WinCloseIcon />
        </button>
      </div>
    </header>
  );
}
