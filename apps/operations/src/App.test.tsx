import { fireEvent, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { json, stubApi } from "./test/api";
import { EVENT_ID, summary } from "./test/fixtures";
import { renderOperationsAt } from "./test/render";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Operations App inside a host router", () => {
  it("renders the events list at its mount point", async () => {
    stubApi(() => json({ nextCursor: null, events: [summary()] }));

    renderOperationsAt("/operations");

    expect(screen.getByRole("heading", { level: 1, name: "Events" })).toBeInTheDocument();
    expect(await screen.findByRole("link", { name: EVENT_ID })).toHaveAttribute(
      "href",
      `/operations/events/${EVENT_ID}`,
    );
  });

  it("navigates to an event inside the router that mounts it", async () => {
    stubApi(() => json({ nextCursor: null, events: [summary()] }));
    renderOperationsAt("/operations");

    fireEvent.click(await screen.findByRole("link", { name: EVENT_ID }));

    expect(
      screen.getByRole("heading", { level: 1, name: new RegExp(EVENT_ID) }),
    ).toBeInTheDocument();
  });

  it("shows a not-found message for an unknown nested path, with a way back", () => {
    stubApi(() => json({ nextCursor: null, events: [] }));

    renderOperationsAt("/operations/no/such/page");

    expect(screen.getByText(/does not exist in Operations/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to events" })).toHaveAttribute(
      "href",
      "/operations",
    );
  });
});
