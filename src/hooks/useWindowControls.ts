import { useCallback, useEffect, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { isTauriEnvironment } from "@/services/tauriClient";

export function useWindowControls() {
  const [isMaximized, setIsMaximized] = useState(false);

  useEffect(() => {
    if (!isTauriEnvironment()) return;
    const win = getCurrentWindow();
    let unlisten: (() => void) | undefined;

    win
      .isMaximized()
      .then(setIsMaximized)
      .catch(() => {});

    win
      .onResized(() => {
        win
          .isMaximized()
          .then(setIsMaximized)
          .catch(() => {});
      })
      .then((fn) => {
        unlisten = fn;
      })
      .catch(() => {});

    return () => {
      unlisten?.();
    };
  }, []);

  const minimize = useCallback(() => {
    if (!isTauriEnvironment()) return;
    getCurrentWindow().minimize().catch(() => {});
  }, []);

  const toggleMaximize = useCallback(() => {
    if (!isTauriEnvironment()) return;
    getCurrentWindow().toggleMaximize().catch(() => {});
  }, []);

  const close = useCallback(() => {
    if (!isTauriEnvironment()) return;
    getCurrentWindow().close().catch(() => {});
  }, []);

  return { isMaximized, minimize, toggleMaximize, close };
}
