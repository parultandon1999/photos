import { useEffect, useState } from "react";
import { cn } from "@/utils/cn";

interface LaunchSplashProps {
  ready: boolean;
}

/** Minimal startup spinner only — fades out smoothly once Photos finishes initializing. */
export function LaunchSplash({ ready }: LaunchSplashProps) {
  const [minElapsed, setMinElapsed] = useState(false);
  const [unmounted, setUnmounted] = useState(false);

  useEffect(() => {
    const t = window.setTimeout(() => setMinElapsed(true), 320);
    return () => window.clearTimeout(t);
  }, []);

  const hiding = ready && minElapsed;

  useEffect(() => {
    if (!hiding) return;
    const t = window.setTimeout(() => setUnmounted(true), 240);
    return () => window.clearTimeout(t);
  }, [hiding]);

  if (unmounted) return null;

  return (
    <div
      className={cn("launch-splash", hiding && "launch-splash--hidden")}
      role="status"
      aria-label="Loading"
    >
      <svg className="launch-spinner" viewBox="0 0 28 28" aria-hidden="true">
        <circle className="launch-spinner-track" cx="14" cy="14" r="11" />
        <circle className="launch-spinner-arc" cx="14" cy="14" r="11" />
      </svg>
    </div>
  );
}
