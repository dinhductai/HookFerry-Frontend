import { arrayOf, boolean, object, string } from "./contract";
import { getJson, postJson, type ApiResult } from "./index";

/*
 * The BFF's sign-in and session (M1-3). The browser holds only the BFF's HttpOnly session cookie and the CSRF cookie:
 * no token ever reaches it, and these calls never return one.
 */

/** Who is signed in: Keycloak's username and realm roles, as `GET /api/session` answers them. */
export type Session = { username: string; roles: string[] };

export const validateSession = object<Session>({ username: string, roles: arrayOf(string) });

/** The answer to a sign-out: whether Keycloak's session ended too, or may remain because Keycloak was unreachable. */
export type SignOut = { providerSignedOut: boolean };

export const validateSignOut = object<SignOut>({ providerSignedOut: boolean });

/** `GET /api/session`: the session, or a 401 `http` error when there is none, or a 503 when Redis is down. */
export function getSession(options: { signal?: AbortSignal } = {}): Promise<ApiResult<Session>> {
  return getJson("/api/session", { ...options, validate: validateSession });
}

/**
 * `POST /api/auth/logout`, with the CSRF header: ends the BFF's session, deletes its cookie, and ends Keycloak's
 * session server to server.
 */
export function signOut(): Promise<ApiResult<SignOut>> {
  return postJson("/api/auth/logout", { validate: validateSignOut });
}

/** The longest path the BFF keeps as the place to return to after the sign-in. */
export const RETURN_TO_MAX_LENGTH = 512;

/**
 * The dashboard path to come back to after the sign-in, under the BFF's own rule: one leading `/`, printable ASCII
 * without `\`, at most 512 characters, never the BFF's `/api` or Keycloak's `/auth` paths. The sign-in page itself,
 * `/login`, is not worth returning to either. Anything else becomes `/`, as the BFF would make it.
 */
export function safeReturnTo(path: string): string {
  if (
    path.length === 0 ||
    path.length > RETURN_TO_MAX_LENGTH ||
    !path.startsWith("/") ||
    path.startsWith("//") ||
    !/^[\x21-\x7e]+$/.test(path) ||
    path.includes("\\")
  ) {
    return "/";
  }
  const pathname = (path.split(/[?#]/, 1)[0] ?? "").toLowerCase();
  const reserved = ["/api", "/auth", "/login"];
  if (reserved.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))) {
    return "/";
  }
  return path;
}

/**
 * Where the browser goes to sign in: the BFF's `GET /api/auth/login`, which redirects to Keycloak and, after the
 * sign-in, back to `returnTo`. A page navigation, never a fetch: the redirects must reach the browser itself.
 */
export function signInUrl(returnTo: string): string {
  return `/api/auth/login?returnTo=${encodeURIComponent(safeReturnTo(returnTo))}`;
}
