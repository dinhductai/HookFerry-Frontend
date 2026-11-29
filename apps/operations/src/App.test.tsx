import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { App } from "./App";

describe("Operations App", () => {
  it("shows the events table with its columns and an empty state", () => {
    render(<App />);

    expect(screen.getByRole("heading", { level: 1, name: "Events" })).toBeInTheDocument();
    const table = screen.getByRole("table", { name: "Webhook events received by HookFerry" });
    expect(
      within(table)
        .getAllByRole("columnheader")
        .map((cell) => cell.textContent),
    ).toEqual(["Event", "Endpoint", "Received", "Status"]);
    expect(within(table).getByRole("cell", { name: "No events yet" })).toBeInTheDocument();
  });
});
