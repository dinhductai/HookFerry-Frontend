// From the shadcn/ui registry (style new-york-v4, 30 Nov 2026). Local changes: `cn` comes from ../lib/utils; it is a
// span, so it fits inside table cells and text; it is hidden from assistive technology (the loading state announces
// itself once); and it fades in after 150 ms instead of pulsing at once (hookferry-skeleton in styles.css).
import * as React from "react";
import { cn } from "../lib/utils";

function Skeleton({ className, ...props }: React.ComponentProps<"span">) {
  return (
    <span
      data-slot="skeleton"
      aria-hidden="true"
      className={cn("hookferry-skeleton inline-block rounded-sm bg-muted", className)}
      {...props}
    />
  );
}

export { Skeleton };
