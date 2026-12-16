import { ApiRequestError, revealEvent, type RevealedEvent } from "@hookferry/api-client";
import { useCallback, useEffect, useRef, useState } from "react";

export type RevealState =
  | { status: "hidden" }
  | { status: "revealing" }
  | { status: "revealed"; values: RevealedEvent }
  | { status: "failed"; error: unknown };

/**
 * The masked values of one event, revealed only when the operator asks (M1-7, FR-50). They live in this component's
 * state and nowhere else: never in the query cache, storage or the URL. Hide drops them, and so does leaving the
 * event, since a new event mounts a new screen. A reveal still in flight is aborted by Hide and by leaving.
 */
export function useReveal(eventId: string) {
  const [state, setState] = useState<RevealState>({ status: "hidden" });
  const inFlight = useRef<AbortController | null>(null);

  const hide = useCallback(() => {
    inFlight.current?.abort();
    inFlight.current = null;
    setState({ status: "hidden" });
  }, []);

  const reveal = useCallback(async () => {
    inFlight.current?.abort();
    const controller = new AbortController();
    inFlight.current = controller;
    setState({ status: "revealing" });
    const result = await revealEvent(eventId, { signal: controller.signal });
    if (controller.signal.aborted) {
      return;
    }
    inFlight.current = null;
    setState(
      result.ok
        ? { status: "revealed", values: result.data }
        : { status: "failed", error: new ApiRequestError(result.error) },
    );
  }, [eventId]);

  useEffect(() => () => inFlight.current?.abort(), []);

  return { state, reveal, hide };
}
