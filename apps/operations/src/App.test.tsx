import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { describe, expect, it } from "vitest";
import App from "./App";
import type { MiniAppProps } from "./contract";

const props: MiniAppProps = {
  contractVersion: 1,
  basePath: "/operations",
  session: { username: "test", roles: [] },
  onUnauthorized: () => undefined,
  telemetry: {},
};

// Mounted the way the Shell mounts it: inside the host's router, under /operations/*.
function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/operations/*" element={<App {...props} />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("Operations App", () => {
  it("shows the events table with its columns and an empty state", () => {
    renderAt("/operations");

    expect(screen.getByRole("heading", { level: 1, name: "Events" })).toBeInTheDocument();
    const table = screen.getByRole("table", { name: "Webhook events received by HookFerry" });
    expect(
      within(table)
        .getAllByRole("columnheader")
        .map((cell) => cell.textContent),
    ).toEqual(["Event", "Endpoint", "Received", "Status"]);
    expect(within(table).getByText(/No events yet/)).toBeInTheDocument();
  });

  it("navigates to a nested route inside the router that mounts it", () => {
    renderAt("/operations");

    fireEvent.click(screen.getByRole("link", { name: "Open a sample event" }));

    expect(screen.getByRole("heading", { level: 1, name: "Event 123" })).toBeInTheDocument();
  });

  it("renders a deep link and links back relative to its mount point", () => {
    renderAt("/operations/events/123");

    expect(screen.getByRole("heading", { level: 1, name: "Event 123" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to events" })).toHaveAttribute(
      "href",
      "/operations",
    );
  });

  it("shows a not-found message for an unknown nested path", () => {
    renderAt("/operations/no/such/page");

    expect(screen.getByText(/does not exist in Operations/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to events" })).toHaveAttribute(
      "href",
      "/operations",
    );
  });
});
