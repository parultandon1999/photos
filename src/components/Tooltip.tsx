import { ReactNode } from "react";
import { cn } from "@/utils/cn";

interface TooltipProps {
  label: string;
  /** Accepted for backwards compatibility; intentionally hidden from main UI chrome. */
  shortcut?: string;
  placement?: "top" | "bottom" | "left" | "right";
  children: ReactNode;
}

export function Tooltip({ label, placement = "bottom", children }: TooltipProps) {
  return (
    <span className="tooltip-wrapper">
      {children}
      <span className={cn("tooltip", `tooltip--${placement}`)} role="tooltip">
        <span>{label}</span>
      </span>
    </span>
  );
}
