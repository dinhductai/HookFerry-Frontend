import { focusManager, onlineManager } from "@tanstack/react-query";

/*
 * The two browser signals that make TanStack Query refresh data nobody asked for, simulated through its managers:
 * the tab regaining focus, and the network coming back.
 */

function regainFocus() {
  focusManager.setFocused(false);
  focusManager.setFocused(true);
}

function reconnect() {
  onlineManager.setOnline(false);
  onlineManager.setOnline(true);
}

/** For it.each: a description and the signal. */
export const browserSignals = [
  ["the tab regains focus", regainFocus],
  ["the network comes back", reconnect],
] as const;

/** Hands focus and network status back to the browser; for afterEach. */
export function resetBrowserSignals() {
  focusManager.setFocused(undefined);
  onlineManager.setOnline(true);
}
