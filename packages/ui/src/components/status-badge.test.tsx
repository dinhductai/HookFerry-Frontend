import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { followSystemColorScheme } from "../lib/theme";
import { StatusBadge } from "./status-badge";

describe("StatusBadge", () => {
  it("shows its status as text with a decorative icon, never as colour alone", () => {
    render(
      <StatusBadge tone="danger" icon="x-circle">
        Failed
      </StatusBadge>,
    );

    const badge = screen.getByText("Failed");
    expect(badge).toHaveAttribute("data-tone", "danger");
    expect(badge).toHaveClass("text-danger");
    expect(badge.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
  });
});

describe("followSystemColorScheme", () => {
  it("follows the system colour scheme on <html> until stopped", () => {
    let listener: (() => void) | undefined;
    const removeEventListener = vi.fn();
    const fake = {
      matches: true,
      addEventListener: (_type: string, callback: () => void) => {
        listener = callback;
      },
      removeEventListener,
    };
    const root = document.createElement("html");

    const stop = followSystemColorScheme(root, fake as unknown as MediaQueryList);
    expect(root).toHaveClass("dark");

    fake.matches = false;
    listener?.();
    expect(root).not.toHaveClass("dark");

    stop();
    expect(removeEventListener).toHaveBeenCalledWith("change", listener);
  });
});
