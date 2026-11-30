import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Alert } from "./alert";
import { CodeBlock } from "./code-block";
import { CopyButton } from "./copy-button";

describe("CopyButton", () => {
  const writeText = vi.fn<(text: string) => Promise<void>>();

  beforeEach(() => {
    vi.useFakeTimers();
    writeText.mockReset();
    vi.stubGlobal("navigator", { clipboard: { writeText } });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("copies the exact value, confirms it to screen readers, then resets after two seconds", async () => {
    writeText.mockResolvedValue();
    render(<CopyButton value="3f2c9a1e-7b4d-4c1a-9e2f-0a1b2c3d4e5f" label="event ID" />);

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Copy event ID" }));
      await Promise.resolve();
    });

    expect(writeText).toHaveBeenCalledWith("3f2c9a1e-7b4d-4c1a-9e2f-0a1b2c3d4e5f");
    expect(screen.getByRole("status")).toHaveTextContent("Copied event ID");

    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(screen.getByRole("status")).toHaveTextContent("");
  });

  it("says so when the clipboard refuses", async () => {
    writeText.mockRejectedValue(new Error("denied"));
    render(
      <CopyButton value="x" label="body">
        Copy
      </CopyButton>,
    );

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Copy" }));
      await Promise.resolve();
    });

    expect(screen.getByRole("status")).toHaveTextContent("Could not copy body");
  });
});

describe("CodeBlock", () => {
  it("renders markup in the text as literal text, never as HTML", () => {
    const { container } = render(
      <CodeBlock
        text={'{"title":"<script>alert(1)</script><img src=x onerror=alert(2)>"}'}
        label="request body"
      />,
    );

    expect(screen.getByRole("region", { name: "request body" })).toHaveTextContent(
      '{"title":"<script>alert(1)</script><img src=x onerror=alert(2)>"}',
    );
    expect(container.querySelector("script")).toBeNull();
    expect(container.querySelector("img")).toBeNull();
  });

  it("wraps lines by default and can stop wrapping", () => {
    render(<CodeBlock text="line" label="body" />);

    const toggle = screen.getByRole("button", { name: "Wrap lines" });
    expect(toggle).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("line")).toHaveClass("whitespace-pre-wrap");

    fireEvent.click(toggle);

    expect(toggle).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByText("line")).toHaveClass("whitespace-pre");
  });

  it("says when it shows only the start of a long text, and shows all of it on request", () => {
    const text = "a".repeat(30) + "b".repeat(10);
    render(<CodeBlock text={text} label="body" previewLength={30} />);

    expect(screen.getByText("Showing the first 30 of 40 characters.")).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "body" }).textContent).toBe("a".repeat(30));
    expect(screen.getByRole("button", { name: "Copy all" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Show all 40 characters" }));

    expect(screen.getByRole("region", { name: "body" }).textContent).toBe(text);
    expect(screen.queryByText(/Showing the first/)).toBeNull();
  });
});

describe("Alert", () => {
  it("is an alert with its title, explanation and action", () => {
    render(
      <Alert
        tone="danger"
        icon="x-circle"
        title="Couldn't load events"
        action={<button>Try again</button>}
      >
        <p>Delivery's database is not reachable.</p>
      </Alert>,
    );

    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("Couldn't load events");
    expect(alert).toHaveTextContent("Delivery's database is not reachable.");
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  });

  it("can be a polite status for a notice beside usable content", () => {
    render(<Alert tone="warning" icon="warning" title="Couldn't refresh events" role="status" />);

    expect(screen.getByRole("status")).toHaveTextContent("Couldn't refresh events");
  });
});
