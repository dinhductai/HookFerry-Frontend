import { act, render, screen, waitFor } from "@testing-library/react";
import { useEffect, useState, type ComponentType } from "react";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { App } from "../App";
import type { MiniAppProps } from "../federation/contract";
import { loadMiniApp } from "../federation/loadMiniApp";
import { MiniAppSlot } from "../federation/MiniAppSlot";
import { callsTo, fakeBff, SIGNED_IN, SIGNED_OUT, type FakeAnswer } from "../test/fakeBff";
import { SessionProvider } from "./SessionProvider";

vi.mock("../federation/loadMiniApp", () => ({ loadMiniApp: vi.fn() }));
const loadMiniAppMock = vi.mocked(loadMiniApp);

const OTHER_USER: FakeAnswer = {
  status: 200,
  body: { username: "other-operator", roles: ["hookferry-admin"] },
};
const FEWER_ROLES: FakeAnswer = {
  status: 200,
  body: { username: "operator", roles: [] },
};

/** What every fake Mini App did: one entry per mount, with the request it started and whether it still holds data. */
type Mount = { app: string; request: AbortController; unmounted: boolean };
let mounts: Mount[] = [];

/**
 * Stands in for a Mini App that loads protected data: on mount it starts a request that never answers, and it holds
 * data in its own state, as a QueryClient would. Unmounting aborts the request, as TanStack Query does for a query
 * nobody observes any more.
 */
function fakeMiniApp(app: string): ComponentType<MiniAppProps> {
  return function FakeMiniApp({ session }: MiniAppProps) {
    const [data] = useState(() => `${app} data of ${session.username}`);
    useEffect(() => {
      const mount: Mount = { app, request: new AbortController(), unmounted: false };
      mounts.push(mount);
      return () => {
        mount.unmounted = true;
        mount.request.abort();
      };
    }, []);
    return <p>{data}</p>;
  };
}

function mountsOf(app: string): Mount[] {
  return mounts.filter((mount) => mount.app === app);
}

const APP_PROPS: MiniAppProps = {
  contractVersion: 1,
  basePath: "/fake",
  session: { username: "operator", roles: ["hookferry-admin"] },
  onUnauthorized: () => undefined,
  telemetry: {},
};

/** Two Mini App slots under one session: what the Shell will hold with more than one Mini App on a page. */
function renderTwoSlots() {
  loadMiniAppMock.mockImplementation((name) => Promise.resolve(fakeMiniApp(name)));
  return render(
    <MemoryRouter>
      <SessionProvider>
        <MiniAppSlot name="first" label="First" appProps={APP_PROPS} />
        <MiniAppSlot name="second" label="Second" appProps={APP_PROPS} />
      </SessionProvider>
    </MemoryRouter>,
  );
}

/** The tab is hidden, then shown again, as when the user comes back from another tab. */
function showTabAgain() {
  act(() => {
    document.dispatchEvent(new Event("visibilitychange"));
  });
}

afterEach(() => {
  loadMiniAppMock.mockReset();
  vi.unstubAllGlobals();
  mounts = [];
});

describe("data follows the session (M1-4)", () => {
  it("asks the BFF again when the tab becomes visible", async () => {
    const fetchMock = fakeBff({ "GET /api/session": [SIGNED_IN] });
    renderTwoSlots();
    await waitFor(() => {
      expect(mountsOf("first")).toHaveLength(1);
    });

    showTabAgain();

    await waitFor(() => {
      expect(callsTo(fetchMock)).toEqual(["GET /api/session", "GET /api/session"]);
    });
  });

  it.each([
    ["another user", OTHER_USER],
    ["the same user with other roles", FEWER_ROLES],
  ])(
    "mounts both Mini Apps afresh for %s, aborting their requests in flight",
    async (_, answer) => {
      fakeBff({ "GET /api/session": [SIGNED_IN, answer] });
      renderTwoSlots();
      await waitFor(() => {
        expect(mounts).toHaveLength(2);
      });
      const before = [...mounts];

      showTabAgain();

      await waitFor(() => {
        expect(mountsOf("first")).toHaveLength(2);
        expect(mountsOf("second")).toHaveLength(2);
      });
      for (const mount of before) {
        expect(mount.unmounted).toBe(true);
        expect(mount.request.signal.aborted).toBe(true);
      }
    },
  );

  it("keeps both Mini Apps when a re-check finds the same user", async () => {
    const fetchMock = fakeBff({ "GET /api/session": [SIGNED_IN, SIGNED_IN] });
    renderTwoSlots();
    await waitFor(() => {
      expect(mounts).toHaveLength(2);
    });

    showTabAgain();
    await waitFor(() => {
      expect(callsTo(fetchMock)).toHaveLength(2);
    });

    expect(mounts).toHaveLength(2);
    expect(mounts.every((mount) => !mount.unmounted && !mount.request.signal.aborted)).toBe(true);
  });

  it("does not count a re-check that cannot reach the BFF as a session change", async () => {
    fakeBff({ "GET /api/session": [SIGNED_IN, { status: 503 }] });
    renderTwoSlots();
    await waitFor(() => {
      expect(mounts).toHaveLength(2);
    });

    showTabAgain();
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(mounts).toHaveLength(2);
  });

  it("drops Operations' data when the session ended in another tab", async () => {
    fakeBff({ "GET /api/session": [SIGNED_IN, SIGNED_OUT] });
    loadMiniAppMock.mockResolvedValue(fakeMiniApp("operations"));
    render(
      <MemoryRouter initialEntries={["/operations"]}>
        <App />
      </MemoryRouter>,
    );
    expect(await screen.findByText("operations data of operator")).toBeInTheDocument();
    const [first] = mounts;

    showTabAgain();

    expect(
      await screen.findByRole("heading", { name: "Sign in to HookFerry" }),
    ).toBeInTheDocument();
    expect(screen.queryByText("operations data of operator")).toBeNull();
    expect(first?.request.signal.aborted).toBe(true);
  });
});
