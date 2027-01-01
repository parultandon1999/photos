import { ReactNode } from "react";
import { cn } from "@/utils/cn";

interface TooltipProps {
  label: string;
  placement?: "right" | "bottom";
  children: ReactNode;
}

export function Tooltip({ label, placement = "bottom", children }: TooltipProps) {
  return (
    <span className="tooltip-wrapper">
      {children}
      <span
        className={cn("tooltip", placement === "right" ? "tooltip--right" : "tooltip--bottom")}
        role="tooltip"
      >
        {label}
      </span>
    </span>
  );
}
