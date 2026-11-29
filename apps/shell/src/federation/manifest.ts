/** The runtime manifest: Mini App name → remote entry URL. Served next to the Shell and never cached. */
export const MANIFEST_PATH = "/config/remotes.json";

const REMOTE_ENTRY_FILE = "remoteEntry.js";

/**
 * Checks one manifest entry and returns it as an absolute URL.
 *
 * The entry must stay on the Shell's origin, inside the Mini App's own prefix `/apps/<name>/`, and name a
 * `remoteEntry.js`. It is resolved first, so dot segments, encoded dots, backslashes, protocol-relative and
 * absolute URLs cannot slip past the check. Encoded slashes or backslashes, query strings and fragments are
 * refused.
 */
export function resolveRemoteEntry(name: string, entry: unknown, origin: string): string {
  if (typeof entry !== "string" || entry.trim() === "") {
    throw new Error(`${MANIFEST_PATH} has no entry for "${name}"`);
  }
  const url = new URL(entry, origin);
  const prefix = `/apps/${name}/`;
  if (
    url.origin !== origin ||
    !url.pathname.startsWith(prefix) ||
    !url.pathname.endsWith(`/${REMOTE_ENTRY_FILE}`) ||
    /%2f|%5c/i.test(url.pathname) ||
    url.search !== "" ||
    url.hash !== ""
  ) {
    throw new Error(
      `${MANIFEST_PATH}: the entry for "${name}" must be a same-origin ${prefix}…/${REMOTE_ENTRY_FILE} URL`,
    );
  }
  return url.href;
}

/** Fetches the manifest without any cache and returns the checked entry URL for one Mini App. */
export async function fetchRemoteEntry(name: string): Promise<string> {
  const response = await fetch(MANIFEST_PATH, {
    cache: "no-store",
    credentials: "same-origin",
    redirect: "error",
  });
  if (!response.ok) {
    throw new Error(`${MANIFEST_PATH} answered HTTP ${String(response.status)}`);
  }
  const manifest: unknown = await response.json();
  if (typeof manifest !== "object" || manifest === null || Array.isArray(manifest)) {
    throw new Error(`${MANIFEST_PATH} is not a JSON object`);
  }
  return resolveRemoteEntry(name, (manifest as Record<string, unknown>)[name], location.origin);
}
