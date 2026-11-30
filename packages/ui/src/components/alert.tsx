import type { ReactNode } from "react";
import { cn } from "../lib/utils";
import { Icon, type IconName } from "./icon";

type AlertTone = "danger" | "warning" | "neutral";

const toneClasses: Record<AlertTone, string> = {
  danger: "border-danger/35 bg-danger-tint [&>[data-icon]]:text-danger",
  warning: "border-warning/35 bg-warning-tint [&>[data-icon]]:text-warning",
  neutral: "border-border bg-subtle [&>[data-icon]]:text-muted-foreground",
};

type AlertProps = {
  tone: AlertTone;
  icon: IconName;
  title: ReactNode;
  /** The explanation, then any facts (codes, correlation ID). */
  children?: ReactNode;
  /** A button or link, such as Try again. */
  action?: ReactNode;
  /**
   * "alert" for a failure that replaces the content; "status" for a notice beside content that is still usable, so a
   * screen reader announces it politely; null when the page announces it itself (content that changes while it is
   * shown, such as a correlation ID per failed poll, would otherwise be announced again and again).
   */
  role?: "alert" | "status" | null;
  className?: string;
};

/** A message that stays until its cause is gone: never auto-dismissed, so it cannot vanish before it is read. */
export function Alert({
  tone,
  icon,
  title,
  children,
  action,
  role = "alert",
  className,
}: AlertProps) {
  return (
    <div
      role={role ?? undefined}
      data-slot="alert"
      data-tone={tone}
      className={cn(
        "grid grid-cols-[16px_1fr] items-start gap-x-2.5 gap-y-1 rounded-lg border px-3.5 py-3 text-sm sm:grid-cols-[16px_1fr_auto]",
        toneClasses[tone],
        className,
      )}
    >
      <Icon name={icon} className="mt-0.5" />
      <div className="col-start-2 flex min-w-0 flex-col gap-1">
        <p className="font-semibold">{title}</p>
        {children}
      </div>
      {action && (
        <div className="col-start-2 mt-1 sm:col-start-3 sm:row-start-1 sm:mt-0 sm:self-center">
          {action}
        </div>
      )}
    </div>
  );
}
