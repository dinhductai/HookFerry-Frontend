import type { ApiError, Session } from "@hookferry/api-client";
import { createContext, useContext } from "react";

/**
 * What the Shell knows about the session (M1-3):
 * - `checking`: the first `GET /api/session` has not answered yet;
 * - `signed-in`: the BFF answered 200 with the user;
 * - `signed-out`: the BFF answered 401, or the user signed out (`signOut` says how it went), so the sign-in page is
 *   next;
 * - `unavailable`: anything else (503 when Redis is down, a network error, a broken answer), with Retry.
 */
export type SessionState =
  | { status: "checking" }
  | { status: "signed-in"; session: Session }
  | { status: "signed-out"; signOut?: SignOutOutcome }
  | { status: "unavailable"; error: ApiError };

/** How a sign-out ended: both sessions, or the BFF's only (Keycloak could not be reached). */
export type SignOutOutcome = "complete" | "partial";

export type SessionContextValue = {
  state: SessionState;
  /**
   * Rises each time the session changes identity (M1-4): a sign-in, a sign-out, an expiry, or another user or other
   * roles after a re-check. Every Mini App slot is keyed by it, so a change unmounts every Mini App and the data it
   * holds. A re-check that finds the same user, or a session check that fails, leaves it as it is.
   */
  epoch: number;
  /** Asks the BFF again; concurrent calls share one request. */
  recheck: () => Promise<void>;
  /** Signs out; resolves with the error when the sign-out failed and the user is still signed in. */
  signOut: () => Promise<ApiError | undefined>;
};

export const SessionContext = createContext<SessionContextValue | undefined>(undefined);

export function useSession(): SessionContextValue {
  const value = useContext(SessionContext);
  if (!value) {
    throw new Error("useSession needs a SessionProvider above it");
  }
  return value;
}
