import type { SVGProps } from "react";
import { cn } from "../lib/utils";

/*
 * HookFerry's icon set: 16 px outline icons drawn for the project (no icon library). One family, one stroke width.
 * Icons are decorative by default (aria-hidden) because every one of them sits beside a visible text label.
 */
const paths = {
  "check-circle": (
    <>
      <circle cx="8" cy="8" r="6.5" />
      <path d="M5.2 8.3l1.9 1.9 3.7-4" />
    </>
  ),
  "x-circle": (
    <>
      <circle cx="8" cy="8" r="6.5" />
      <path d="M5.8 5.8l4.4 4.4M10.2 5.8l-4.4 4.4" />
    </>
  ),
  clock: (
    <>
      <circle cx="8" cy="8" r="6.5" />
      <path d="M8 4.8V8l2.2 1.4" />
    </>
  ),
  "half-circle": (
    <>
      <circle cx="8" cy="8" r="6.5" />
      <path d="M8 3.5a4.5 4.5 0 0 1 0 9z" fill="currentColor" stroke="none" />
    </>
  ),
  "dashed-ring": (
    <>
      <circle cx="8" cy="8" r="6.5" strokeDasharray="2.6 2.4" />
      <circle cx="8" cy="8" r="1.6" fill="currentColor" stroke="none" />
    </>
  ),
  "pause-circle": (
    <>
      <circle cx="8" cy="8" r="6.5" />
      <path d="M6.3 5.6v4.8M9.7 5.6v4.8" />
    </>
  ),
  ban: (
    <>
      <circle cx="8" cy="8" r="6.5" />
      <path d="M3.6 12.4l8.8-8.8" />
    </>
  ),
  "dashed-minus": (
    <>
      <circle cx="8" cy="8" r="6.5" strokeDasharray="2.6 2.4" />
      <path d="M5.5 8h5" />
    </>
  ),
  copy: (
    <>
      <rect x="5.5" y="5.5" width="8" height="8" rx="1.5" />
      <path d="M10.5 3.5v-.5A1.5 1.5 0 0 0 9 1.5H4A1.5 1.5 0 0 0 2.5 3v5A1.5 1.5 0 0 0 4 9.5h.5" />
    </>
  ),
  check: <path d="M3.5 8.5l3 3 6-7" />,
  refresh: (
    <>
      <path d="M13 3.5v3h-3" />
      <path d="M12.6 6.5A5 5 0 1 0 13 9" />
    </>
  ),
  pause: <path d="M5.5 3.5v9M10.5 3.5v9" />,
  play: <path d="M5 3.5v9l7-4.5z" />,
  "arrow-left": <path d="M13 8H3.5M7.5 4L3.5 8l4 4" />,
  "chevron-right": <path d="M6 3.5L10.5 8 6 12.5" />,
  warning: (
    <>
      <path d="M8 1.8L15 14H1z" />
      <path d="M8 6.2v3.6M8 11.9v.1" />
    </>
  ),
  lock: (
    <>
      <rect x="3" y="7" width="10" height="7" rx="1.5" />
      <path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" />
    </>
  ),
  inbox: (
    <>
      <path d="M2 8.7l1.7-5h8.6l1.7 5V12.5H2z" />
      <path d="M2 8.7h3.3l1 1.6h3.4l1-1.6H14" />
    </>
  ),
} as const;

export type IconName = keyof typeof paths;

type IconProps = Omit<SVGProps<SVGSVGElement>, "children"> & { name: IconName };

export function Icon({ name, className, ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      data-icon={name}
      className={cn("size-4 shrink-0", className)}
      {...props}
    >
      {paths[name]}
    </svg>
  );
}
