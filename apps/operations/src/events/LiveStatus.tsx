import { cn } from "@hookferry/ui";
import { useEffect, useState, type ReactNode } from "react";
import { formatClockTime } from "./format";

export type LiveState = "live" | "paused" | "stale" | "idle";

const dotClasses: Record<LiveState, string> = {
  live: "bg-success ring-success-tint",
  paused: "bg-neutral ring-neutral-tint",
  stale: "bg-warning ring-warning-tint",
  idle: "bg-neutral ring-neutral-tint",
};

type LiveStatusProps = {
  state: LiveState;
  /** What the state means here: "Live · refreshes every 2 s". */
  children: ReactNode;
  /** When data was last loaded successfully (epoch milliseconds); 0 before the first load. */
  updatedAt: number;
  /**
   * While live, how old the data may get before it is called out of date even though nothing has failed yet: a
   * request can hang without an answer (until the API client's timeout), and the screen must not look fresh meanwhile.
   */
  staleAfterMillis?: number;
};

/**
 * Whether the data on screen is being refreshed, and from when it is. Out-of-date data is never presented as fresh:
 * after a failed refresh, or while live data stops arriving, it says "Out of date" and shows the time of the last
 * successful load. Not a live region: polling must not make a screen reader talk every 2 seconds.
 */
export function LiveStatus({ state, children, updatedAt, staleAfterMillis }: LiveStatusProps) {
  const limit = state === "live" ? staleAfterMillis : undefined;
  const now = useNow(1000, limit !== undefined);
  const waiting = limit !== undefined && updatedAt > 0 && now - updatedAt > limit;
  const shown: LiveState = waiting ? "stale" : state;
  return (
    <p className="inline-flex items-center gap-2 text-xs text-muted-foreground">
      <span
        aria-hidden="true"
        className={cn("size-2 rounded-full ring-[3px]", dotClasses[shown])}
      />
      <span>
        {shown === "stale" && <b className="font-semibold text-warning">Out of date · </b>}
        {waiting ? "waiting for an answer" : children}
        {updatedAt > 0 && (
          <>
            {" · "}
            {shown === "stale" ? "last updated " : "updated "}
            <time className="tabular-nums" dateTime={new Date(updatedAt).toISOString()}>
              {formatClockTime(updatedAt)}
            </time>
          </>
        )}
      </span>
    </p>
  );
}

/** The current time, refreshed every `intervalMillis` while `active`, so an age-based label stays true. */
function useNow(intervalMillis: number, active: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) {
      return undefined;
    }
    const timer = setInterval(() => {
      setNow(Date.now());
    }, intervalMillis);
    return () => {
      clearInterval(timer);
    };
  }, [intervalMillis, active]);
  return now;
}
