import { getSession, signOut, type ApiError } from "@hookferry/api-client";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { SessionContext, type SessionState } from "./sessionContext";

function stateOf(result: Awaited<ReturnType<typeof getSession>>): SessionState {
  if (result.ok) {
    return { status: "signed-in", session: result.data };
  }
  if (result.error.kind === "http" && result.error.status === 401) {
    return { status: "signed-out" };
  }
  return { status: "unavailable", error: result.error };
}

/**
 * Who the session belongs to: the user and their roles while signed in, nobody once signed out, and unknown while
 * checking or when the check failed, which changes nothing.
 */
function identityOf(state: SessionState): string | undefined {
  switch (state.status) {
    case "signed-in":
      return JSON.stringify([state.session.username, [...state.session.roles].sort()]);
    case "signed-out":
      return "signed-out";
    default:
      return undefined;
  }
}

type Tracked = { state: SessionState; epoch: number; identity: string | undefined };

/** The next state, with the epoch raised when the session's identity changed. */
function track(previous: Tracked, state: SessionState): Tracked {
  const identity = identityOf(state);
  if (identity === undefined || identity === previous.identity) {
    return { ...previous, state };
  }
  return { state, epoch: previous.epoch + 1, identity };
}

/**
 * Holds the session for the whole Shell. It asks `GET /api/session` once at start, again when a Mini App reports a
 * 401, when the user retries, and when the tab becomes visible again (M1-4), to notice a sign-out or another user in
 * another tab. It never polls. The browser holds no token: only the BFF's cookies.
 */
export function SessionProvider({ children }: { children: ReactNode }) {
  const [tracked, setTracked] = useState<Tracked>({
    state: { status: "checking" },
    epoch: 0,
    identity: undefined,
  });
  const inFlight = useRef<Promise<void> | undefined>(undefined);
  const setState = useCallback((state: SessionState) => {
    setTracked((previous) => track(previous, state));
  }, []);

  const recheck = useCallback(() => {
    inFlight.current ??= getSession()
      .then((result) => {
        setState(stateOf(result));
      })
      .finally(() => {
        inFlight.current = undefined;
      });
    return inFlight.current;
  }, [setState]);

  useEffect(() => {
    void recheck();
  }, [recheck]);

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        void recheck();
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [recheck]);

  const endSession = useCallback(async (): Promise<ApiError | undefined> => {
    const result = await signOut();
    // A 401 means the session had already ended: the user is signed out of HookFerry either way.
    const alreadyEnded = !result.ok && result.error.kind === "http" && result.error.status === 401;
    if (!result.ok && !alreadyEnded) {
      return result.error;
    }
    setState({
      status: "signed-out",
      signOut: result.ok && result.data.providerSignedOut ? "complete" : "partial",
    });
    return undefined;
  }, [setState]);

  const { state, epoch } = tracked;
  const value = useMemo(
    () => ({ state, epoch, recheck, signOut: endSession }),
    [state, epoch, recheck, endSession],
  );
  return <SessionContext value={value}>{children}</SessionContext>;
}
