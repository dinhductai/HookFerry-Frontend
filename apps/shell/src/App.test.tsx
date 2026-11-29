import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { App } from "./App";

describe("Shell App", () => {
  it("shows the product heading and a link to Operations styled as a button", () => {
    render(<App />);

    expect(screen.getByRole("heading", { level: 1, name: "HookFerry" })).toBeInTheDocument();
    const link = screen.getByRole("link", { name: "Open Operations" });
    expect(link).toHaveAttribute("href", "/operations");
    expect(link).toHaveAttribute("data-slot", "button");
  });
});
