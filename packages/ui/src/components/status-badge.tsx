import type { ReactNode } from "react";
import { statusToneClasses, type StatusTone } from "../lib/status-tones";
import { cn } from "../lib/utils";
import { Icon, type IconName } from "./icon";

type StatusBadgeProps = {
  tone: StatusTone;
  icon: IconName;
  children: ReactNode;
  className?: string;
};

/** A compact status label: tone colours, an icon and text, kept on one line. */
export function StatusBadge({ tone, icon, children, className }: StatusBadgeProps) {
  return (
    <span
      data-slot="status-badge"
      data-tone={tone}
      className={cn(
        "inline-flex h-[22px] shrink-0 items-center gap-1.5 rounded-sm px-2 text-xs leading-none font-medium whitespace-nowrap",
        statusToneClasses[tone],
        className,
      )}
    >
      <Icon name={icon} className="size-3.5" />
      {children}
    </span>
  );
}
