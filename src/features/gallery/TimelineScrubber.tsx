import { useCallback, useMemo, useRef, useState } from "react";
import { cn } from "@/utils/cn";

export interface TimelineScrubberEntry {
  key: string;
  label: string;
}

interface TimelineScrubberProps {
  groups: TimelineScrubberEntry[];
  onJumpToKey: (key: string) => void;
}

/**
 * Right-edge Year / Month fast-jump timeline scrubber rail (matching Windows 11 Photos).
 * Click or drag anywhere along the rail to jump directly to a date group.
 */
export function TimelineScrubber({ groups, onJumpToKey }: TimelineScrubberProps) {
  const railRef = useRef<HTMLDivElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [activeIdx, setActiveIdx] = useState<number | null>(null);

  // Deduplicate adjacent identical year/month labels to keep rail airy and legible
  const ticks = useMemo(() => {
    if (groups.length < 2) return [];
    const maxTicks = Math.min(groups.length, 28);
    const out: Array<{ key: string; label: string; ratio: number }> = [];
    for (let i = 0; i < maxTicks; i++) {
      const idx = Math.round((i / Math.max(1, maxTicks - 1)) * (groups.length - 1));
      const g = groups[idx];
      // Shorten long labels ("January 2027" -> "Jan 2027")
      const short = g.label.replace(/^([A-Za-z]{3})[a-z]+/, "$1");
      out.push({ key: g.key, label: short, ratio: i / Math.max(1, maxTicks - 1) });
    }
    return out;
  }, [groups]);

  const pickAtClientY = useCallback(
    (clientY: number) => {
      const rail = railRef.current;
      if (!rail || ticks.length === 0) return;
      const rect = rail.getBoundingClientRect();
      const frac = Math.max(0, Math.min(1, (clientY - rect.top) / Math.max(1, rect.height)));
      const idx = Math.round(frac * (ticks.length - 1));
      setActiveIdx(idx);
      onJumpToKey(ticks[idx].key);
    },
    [ticks, onJumpToKey]
  );

  if (ticks.length < 2) return null;

  const activeTick = activeIdx !== null ? ticks[activeIdx] : null;

  return (
    <div
      ref={railRef}
      className={cn("tl-scrubber", dragging && "tl-scrubber--dragging")}
      aria-label="Timeline jump scrubber"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        setDragging(true);
        pickAtClientY(e.clientY);
      }}
      onPointerMove={(e) => {
        if (dragging) {
          pickAtClientY(e.clientY);
        } else {
          const rect = e.currentTarget.getBoundingClientRect();
          const frac = Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height)));
          setActiveIdx(Math.round(frac * (ticks.length - 1)));
        }
      }}
      onPointerUp={() => setDragging(false)}
      onPointerLeave={() => {
        if (!dragging) setActiveIdx(null);
      }}
    >
      {ticks.map((tick, i) => (
        <span
          key={tick.key}
          className={cn(
            "tl-tick",
            i === 0 || i === ticks.length - 1 || i % 4 === 0 ? "tl-tick--major" : "",
            activeIdx === i && "tl-tick--active"
          )}
          style={{ top: `${tick.ratio * 100}%` }}
        />
      ))}

      {activeTick && (
        <div
          className="tl-bubble"
          style={{ top: `${Math.max(4, Math.min(96, activeTick.ratio * 100))}%` }}
        >
          {activeTick.label}
        </div>
      )}
    </div>
  );
}
