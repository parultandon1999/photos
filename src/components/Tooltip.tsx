import { ReactNode } from "react";
import { cn } from "@/utils/cn";

interface TooltipProps {
  label: string;
  shortcut?: string;
  placement?: "top" | "bottom" | "left" | "right";
  children: ReactNode;
}

export function Tooltip({ label, shortcut, placement = "bottom", children }: TooltipProps) {
  return (
    <span className="tooltip-wrapper">
      {children}
      <span className={cn("tooltip", `tooltip--${placement}`)} role="tooltip">
        <span>{label}</span>
        {shortcut && <kbd className="tooltip-kbd">{shortcut}</kbd>}
      </span>
    </span>
  );
}
