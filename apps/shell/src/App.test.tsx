import { fireEvent, render, screen, within } from "@testing-library/react";
import type { ComponentType } from "react";
import { MemoryRouter, useLocation } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "./App";
import type { MiniAppProps } from "./federation/contract";
import { loadMiniApp } from "./federation/loadMiniApp";
import { fakeBff, SIGNED_IN } from "./test/fakeBff";

vi.mock("./federation/loadMiniApp", () => ({ loadMiniApp: vi.fn() }));
const loadMiniAppMock = vi.mocked(loadMiniApp);

// Stands in for the federated Operations App: it reads the Shell's router context and its props.
function FakeOperations({ basePath, contractVersion }: MiniAppProps) {
  const location = useLocation();
  return (
    <p>
      Operations v{contractVersion} at {basePath}, route {location.pathname}
    </p>
  );
}

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  fakeBff({ "GET /api/session": [SIGNED_IN] });
});

afterEach(() => {
  loadMiniAppMock.mockReset();
  vi.unstubAllGlobals();
});

describe("Shell App, signed in", () => {
  it("shows the start page with a link to Operations", async () => {
    renderAt("/");

    expect(await screen.findByRole("heading", { level: 1, name: "HookFerry" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open Operations" })).toHaveAttribute(
      "href",
      "/operations",
    );
    expect(loadMiniAppMock).not.toHaveBeenCalled();
  });

  it("loads Operations under /operations/* and gives it the contract props and the Shell's router", async () => {
    loadMiniAppMock.mockResolvedValue(FakeOperations as ComponentType<MiniAppProps>);

    renderAt("/operations/events/7");

    expect(
      await screen.findByText("Operations v1 at /operations, route /operations/events/7"),
    ).toBeInTheDocument();
    expect(loadMiniAppMock).toHaveBeenCalledWith("operations", 0);
  });

  it("shows a fallback when Operations cannot be loaded, and Retry loads it again", async () => {
    loadMiniAppMock
      .mockRejectedValueOnce(new Error("remoteEntry.js answered 502"))
      .mockResolvedValueOnce(FakeOperations as ComponentType<MiniAppProps>);
    vi.spyOn(console, "error").mockImplementation(() => undefined);

    renderAt("/operations");

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Operations is unavailable");
    expect(screen.getByRole("navigation", { name: "Main" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Retry" }));

    expect(await screen.findByText(/^Operations v1 at \/operations/)).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(loadMiniAppMock).toHaveBeenNthCalledWith(2, "operations", 1);
  });

  it("has a skip link to its one main landmark and marks the current section in the navigation", async () => {
    loadMiniAppMock.mockResolvedValue(FakeOperations as ComponentType<MiniAppProps>);

    renderAt("/operations/events/7");

    expect(await screen.findByText(/^Operations v1/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Skip to main content" })).toHaveAttribute(
      "href",
      "#main",
    );
    expect(screen.getAllByRole("main")).toHaveLength(1);
    expect(screen.getByRole("main")).toHaveAttribute("id", "main");
    expect(
      within(screen.getByRole("navigation", { name: "Main" })).getByRole("link", {
        name: "Operations",
      }),
    ).toHaveAttribute("aria-current", "page");
    expect(await screen.findByText(/^Operations v1/)).toBeInTheDocument();
  });

  it("loads Management under /management/* with its own base path, and links both apps in the navigation (M1-5)", async () => {
    loadMiniAppMock.mockResolvedValue(FakeOperations as ComponentType<MiniAppProps>);

    renderAt("/management/projects/1");

    expect(
      await screen.findByText("Operations v1 at /management, route /management/projects/1"),
    ).toBeInTheDocument();
    expect(loadMiniAppMock).toHaveBeenCalledWith("management", 0);
    const navigation = within(screen.getByRole("navigation", { name: "Main" }));
    expect(navigation.getByRole("link", { name: "Management" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(navigation.getByRole("link", { name: "Operations" })).not.toHaveAttribute(
      "aria-current",
    );
  });

  it("shows a not-found page for an unknown path", async () => {
    renderAt("/nowhere");

    expect(await screen.findByText(/This page does not exist/)).toBeInTheDocument();
  });
});
