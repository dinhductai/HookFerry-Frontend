import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ComponentType } from "react";
import { MemoryRouter, useLocation } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../App";
import type { MiniAppProps } from "../federation/contract";
import { loadMiniApp } from "../federation/loadMiniApp";
import { callsTo, fakeBff, SIGNED_IN, SIGNED_OUT } from "../test/fakeBff";

vi.mock("../federation/loadMiniApp", () => ({ loadMiniApp: vi.fn() }));
const loadMiniAppMock = vi.mocked(loadMiniApp);

/** Shows where the router is, so tests can see the Shell's redirects. */
function Where() {
  const location = useLocation();
  return <output aria-label="location">{location.pathname + location.search}</output>;
}

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
      <Where />
    </MemoryRouter>,
  );
}

function location(): string | null {
  return screen.getByRole("status", { name: "location" }).textContent;
}

// Stands in for Operations: shows its session prop, and reports a 401 as a Mini App does.
let reportUnauthorized: (() => void) | undefined;
function FakeOperations({ session, onUnauthorized }: MiniAppProps) {
  reportUnauthorized = onUnauthorized;
  return (
    <p>
      Operations for {session.username} ({session.roles.join(", ")})
    </p>
  );
}

beforeEach(() => {
  document.cookie = "XSRF-TOKEN=csrf-1; path=/";
});

afterEach(() => {
  loadMiniAppMock.mockReset();
  vi.unstubAllGlobals();
  document.cookie = "XSRF-TOKEN=; max-age=0; path=/";
  reportUnauthorized = undefined;
});

describe("the session context", () => {
  it("checks the session once at start, and shows a status meanwhile", async () => {
    const fetchMock = fakeBff({ "GET /api/session": [SIGNED_IN] });

    renderAt("/");

    expect(screen.getByText("Checking your session…")).toBeInTheDocument();
    expect(await screen.findByText("operator")).toBeInTheDocument();
    expect(callsTo(fetchMock)).toEqual(["GET /api/session"]);
  });

  it("gives Operations the real session view", async () => {
    fakeBff({ "GET /api/session": [SIGNED_IN] });
    loadMiniAppMock.mockResolvedValue(FakeOperations as ComponentType<MiniAppProps>);

    renderAt("/operations");

    expect(
      await screen.findByText("Operations for operator (hookferry-admin)"),
    ).toBeInTheDocument();
  });

  it("sends a user without a session to the sign-in page, remembering where they were", async () => {
    fakeBff({ "GET /api/session": [SIGNED_OUT] });

    renderAt("/operations/events/7?view=runs");

    expect(
      await screen.findByRole("heading", { name: "Sign in to HookFerry" }),
    ).toBeInTheDocument();
    expect(location()).toBe("/login?returnTo=%2Foperations%2Fevents%2F7%3Fview%3Druns");
    expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute(
      "href",
      "/api/auth/login?returnTo=%2Foperations%2Fevents%2F7%3Fview%3Druns",
    );
    expect(screen.queryByRole("navigation", { name: "Main" })).not.toBeInTheDocument();
    expect(loadMiniAppMock).not.toHaveBeenCalled();
  });

  it.each([
    [503, "HookFerry's session store is unavailable."],
    [500, "HookFerry didn't answer as expected."],
  ])("says so with Retry when the session check answers %i", async (status, message) => {
    const fetchMock = fakeBff({ "GET /api/session": [{ status }, SIGNED_IN] });

    renderAt("/operations");

    expect(await screen.findByText("Couldn't check your session")).toBeInTheDocument();
    expect(screen.getByText(new RegExp(message))).toBeInTheDocument();
    expect(screen.getByText("bff-corr-1")).toBeInTheDocument();
    expect(location()).toBe("/operations");

    fireEvent.click(screen.getByRole("button", { name: "Try again" }));

    expect(await screen.findByText("operator")).toBeInTheDocument();
    expect(callsTo(fetchMock)).toEqual(["GET /api/session", "GET /api/session"]);
  });

  it("asks the BFF again when a Mini App reports a 401, and goes to sign-in once the session is gone", async () => {
    const fetchMock = fakeBff({ "GET /api/session": [SIGNED_IN, SIGNED_OUT] });
    loadMiniAppMock.mockResolvedValue(FakeOperations as ComponentType<MiniAppProps>);
    renderAt("/operations/events");
    await screen.findByText(/^Operations for operator/);

    await act(async () => {
      reportUnauthorized?.();
      reportUnauthorized?.();
      await Promise.resolve();
    });

    expect(
      await screen.findByRole("heading", { name: "Sign in to HookFerry" }),
    ).toBeInTheDocument();
    expect(location()).toBe("/login?returnTo=%2Foperations%2Fevents");
    // Two reports at once share one check.
    expect(callsTo(fetchMock)).toEqual(["GET /api/session", "GET /api/session"]);
  });

  it("stays on the page when the session is still there after a Mini App's 401", async () => {
    const fetchMock = fakeBff({ "GET /api/session": [SIGNED_IN] });
    loadMiniAppMock.mockResolvedValue(FakeOperations as ComponentType<MiniAppProps>);
    renderAt("/operations");
    await screen.findByText(/^Operations for operator/);

    await act(async () => {
      reportUnauthorized?.();
      await Promise.resolve();
    });

    expect(screen.getByText(/^Operations for operator/)).toBeInTheDocument();
    expect(location()).toBe("/operations");
    expect(callsTo(fetchMock)).toEqual(["GET /api/session", "GET /api/session"]);
  });
});

describe("the sign-in page", () => {
  it("sends a signed-in user on to where they were going", async () => {
    fakeBff({ "GET /api/session": [SIGNED_IN] });

    renderAt("/login?returnTo=%2Foperations");

    await waitFor(() => {
      expect(location()).toBe("/operations");
    });
  });

  it("never returns to a path outside the dashboard", async () => {
    fakeBff({ "GET /api/session": [SIGNED_OUT] });

    renderAt("/login?returnTo=%2F%2Fevil.example");

    expect(await screen.findByRole("link", { name: "Sign in" })).toHaveAttribute(
      "href",
      "/api/auth/login?returnTo=%2F",
    );
  });

  it.each([
    ["provider-unavailable", "The sign-in service is unavailable"],
    ["session-store-unavailable", "HookFerry can't start a session"],
    ["sign-in-failed", "The sign-in didn't complete"],
    ["<b>made-up</b>", "The sign-in didn't complete"],
  ])("shows a fixed message for the error %s, never the code", async (code, title) => {
    fakeBff({ "GET /api/session": [SIGNED_OUT] });

    renderAt(`/login?error=${encodeURIComponent(code)}`);

    expect(await screen.findByRole("alert")).toHaveTextContent(title);
    expect(within(screen.getByRole("main")).queryByText(/made-up/)).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute(
      "href",
      "/api/auth/login?returnTo=%2F",
    );
  });
});

describe("sign-out", () => {
  it.each([
    [true, "You signed out", "complete"],
    [false, "You signed out of HookFerry only", "partial"],
  ])(
    "POSTs the sign-out with the CSRF header; Keycloak signed out: %s",
    async (providerSignedOut, title, outcome) => {
      const fetchMock = fakeBff({
        "GET /api/session": [SIGNED_IN],
        "POST /api/auth/logout": [{ status: 200, body: { providerSignedOut } }],
      });
      renderAt("/operations");
      loadMiniAppMock.mockResolvedValue(FakeOperations as ComponentType<MiniAppProps>);

      fireEvent.click(await screen.findByRole("button", { name: "Sign out" }));

      expect(await screen.findByText(title)).toBeInTheDocument();
      expect(location()).toBe(`/login?signedOut=${outcome}`);
      expect(screen.queryByText("operator")).not.toBeInTheDocument();
      const [, init] = fetchMock.mock.calls[1] ?? [];
      expect(init?.headers).toMatchObject({ "X-XSRF-TOKEN": "csrf-1" });
      expect(callsTo(fetchMock)).toEqual(["GET /api/session", "POST /api/auth/logout"]);
    },
  );

  it("keeps the user signed in and says so when the sign-out fails", async () => {
    fakeBff({
      "GET /api/session": [SIGNED_IN],
      "POST /api/auth/logout": [
        { status: 403, body: { type: "urn:hookferry:problem:csrf-token-invalid", status: 403 } },
      ],
    });
    renderAt("/");

    fireEvent.click(await screen.findByRole("button", { name: "Sign out" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Sign-out failed");
    expect(screen.getByText("operator")).toBeInTheDocument();
    expect(location()).toBe("/");
  });
});
