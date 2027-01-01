import { useEffect, useState } from "react";
import { BrandMarkIcon } from "@/components/Icons";
import { cn } from "@/utils/cn";

interface LaunchSplashProps {
  ready: boolean;
}

/** Minimal, theme-aware startup splash with smooth spinner shown while Photos hydrates settings & SQLite. */
export function LaunchSplash({ ready }: LaunchSplashProps) {
  const [minElapsed, setMinElapsed] = useState(false);
  const [unmounted, setUnmounted] = useState(false);

  useEffect(() => {
    const t = window.setTimeout(() => setMinElapsed(true), 420);
    return () => window.clearTimeout(t);
  }, []);

  const hiding = ready && minElapsed;

  useEffect(() => {
    if (!hiding) return;
    const t = window.setTimeout(() => setUnmounted(true), 320);
    return () => window.clearTimeout(t);
  }, [hiding]);

  if (unmounted) return null;

  return (
    <div
      className={cn("launch-splash", hiding && "launch-splash--hidden")}
      role="status"
      aria-label="Loading Photos"
    >
      <div className="launch-splash-inner">
        <div className="launch-mark">
          <BrandMarkIcon size={30} />
        </div>
        <span className="launch-title">Photos</span>
        <svg className="launch-spinner" viewBox="0 0 28 28" aria-hidden="true">
          <circle className="launch-spinner-track" cx="14" cy="14" r="11" />
          <circle className="launch-spinner-arc" cx="14" cy="14" r="11" />
        </svg>
      </div>
    </div>
  );
}
