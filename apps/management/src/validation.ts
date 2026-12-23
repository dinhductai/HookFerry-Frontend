import { DESTINATION_MAX_LENGTH, NAME_MAX_LENGTH } from "@hookferry/api-client";

/*
 * The checks Management makes, repeated in the form so a mistake is shown before a request is sent. Management still
 * checks everything itself, its host allow-list included, and its 400 is shown as it comes.
 */

/** Why a name is refused, or undefined: 1 to 100 characters after trimming, no control characters. */
export function nameProblem(name: string): string | undefined {
  const trimmed = name.trim();
  if (trimmed.length === 0) return "Enter a name.";
  if (trimmed.length > NAME_MAX_LENGTH) {
    return `Use at most ${String(NAME_MAX_LENGTH)} characters.`;
  }
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f]/.test(trimmed)) return "Remove the control characters.";
  return undefined;
}

/**
 * Why a destination is refused, or undefined: an absolute http or https URL with a host, without a user name or
 * password, of at most 2,048 characters. Whether its host is allowed is Management's decision.
 */
export function destinationProblem(destination: string): string | undefined {
  const text = destination.trim();
  if (text.length === 0) return "Enter the URL to deliver webhooks to.";
  if (text.length > DESTINATION_MAX_LENGTH) {
    return `Use at most ${String(DESTINATION_MAX_LENGTH)} characters.`;
  }
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    return "Enter an absolute URL, such as http://host.docker.internal:3000/webhooks.";
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return "Use an http or https URL.";
  if (url.hostname === "") return "Include a host.";
  if (url.username !== "" || url.password !== "") {
    return "Remove the user name and password from the URL.";
  }
  return undefined;
}

/** Why a delivery setting is refused, or undefined: a whole number from 1 to its maximum. */
export function wholeNumberProblem(text: string, max: number): string | undefined {
  const value = /^\d+$/.test(text.trim()) ? Number(text) : 0;
  return value >= 1 && value <= max ? undefined : `Enter a whole number from 1 to ${String(max)}.`;
}

const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

/**
 * Whether a destination points at the loopback address (FR-10). Delivery runs in a container, where localhost is the
 * container itself, not the machine the browser runs on.
 */
export function isLoopbackDestination(destination: string): boolean {
  try {
    const host = new URL(destination.trim()).hostname.toLowerCase();
    return LOOPBACK_HOSTS.has(host) || host.endsWith(".localhost") || host.startsWith("127.");
  } catch {
    return false;
  }
}

/**
 * The URL a provider sends webhooks to: the edge's webhook listener on this page's host, port 8081 by default
 * (HOOKFERRY_WEBHOOK_PORT changes it, which this page cannot know), and the token in the path.
 */
export function ingestUrl(token: string, page: Location = globalThis.location): string {
  return `${page.protocol}//${page.hostname}:8081/hooks/${token}`;
}

/** A text field's value from a submitted form; "" when it is missing or not text. */
export function formText(form: HTMLFormElement, name: string): string {
  const value = new FormData(form).get(name);
  return typeof value === "string" ? value : "";
}
