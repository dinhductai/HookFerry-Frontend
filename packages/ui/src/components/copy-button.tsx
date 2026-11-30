import { useEffect, useState, type ReactNode } from "react";
import { cn } from "../lib/utils";
import { Button } from "./button";
import { Icon } from "./icon";

type CopyButtonProps = {
  /** The exact text to copy. */
  value: string;
  /** What is copied, for the accessible name and the confirmation: "event ID", "body". */
  label: string;
  /** Visible text; without it the button shows only an icon and is named "Copy <label>". */
  children?: ReactNode;
  className?: string;
};

type CopyState = "idle" | "copied" | "failed";

/**
 * Copies `value` to the clipboard on a click, then confirms it for two seconds, visibly and through a status message
 * for screen readers. The value is only written to the clipboard: never stored or logged.
 */
export function CopyButton({ value, label, children, className }: CopyButtonProps) {
  const [state, setState] = useState<CopyState>("idle");

  useEffect(() => {
    if (state === "idle") {
      return undefined;
    }
    const timer = setTimeout(() => {
      setState("idle");
    }, 2000);
    return () => {
      clearTimeout(timer);
    };
  }, [state]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setState("copied");
    } catch {
      // No clipboard (an insecure context) or permission refused.
      setState("failed");
    }
  }

  const iconOnly = children === undefined;
  return (
    <span className="inline-flex items-center">
      <Button
        type="button"
        variant="ghost"
        size={iconOnly ? "icon-xs" : "xs"}
        aria-label={iconOnly ? `Copy ${label}` : undefined}
        onClick={() => void copy()}
        className={cn("relative text-muted-foreground hover:text-foreground", className)}
      >
        <Icon name={state === "copied" ? "check" : "copy"} className="size-3.5" />
        {children}
      </Button>
      <span role="status" className="sr-only">
        {state === "copied"
          ? `Copied ${label}`
          : state === "failed"
            ? `Could not copy ${label}`
            : ""}
      </span>
    </span>
  );
}
