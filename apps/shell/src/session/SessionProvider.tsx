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
 * Holds the session for the whole Shell. It asks `GET /api/session` once at start, again when a Mini App reports a
 * 401 or the user retries, and never polls. The browser holds no token: only the BFF's cookies.
 */
export function SessionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<SessionState>({ status: "checking" });
  const inFlight = useRef<Promise<void> | undefined>(undefined);

  const recheck = useCallback(() => {
    inFlight.current ??= getSession()
      .then((result) => {
        setState(stateOf(result));
      })
      .finally(() => {
        inFlight.current = undefined;
      });
    return inFlight.current;
  }, []);

  useEffect(() => {
    void recheck();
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
  }, []);

  const value = useMemo(
    () => ({ state, recheck, signOut: endSession }),
    [state, recheck, endSession],
  );
  return <SessionContext value={value}>{children}</SessionContext>;
}
