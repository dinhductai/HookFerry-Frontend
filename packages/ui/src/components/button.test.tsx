import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Button } from "./button";

describe("Button", () => {
  it("renders a button with its accessible name and the default variant", () => {
    render(<Button>Retry</Button>);

    const button = screen.getByRole("button", { name: "Retry" });
    expect(button).toHaveAttribute("data-variant", "default");
    expect(button).toHaveClass("bg-primary");
  });

  it("calls onClick when pressed", () => {
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Retry</Button>);

    screen.getByRole("button", { name: "Retry" }).click();

    expect(onClick).toHaveBeenCalledOnce();
  });

  it("renders its child element instead of a button when asChild is set", () => {
    render(
      <Button asChild variant="outline">
        <a href="/operations">Open Operations</a>
      </Button>,
    );

    const link = screen.getByRole("link", { name: "Open Operations" });
    expect(link).toHaveAttribute("href", "/operations");
    expect(link).toHaveClass("border");
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("lets a caller's class override a conflicting variant class", () => {
    render(<Button className="h-12">Retry</Button>);

    const button = screen.getByRole("button", { name: "Retry" });
    expect(button).toHaveClass("h-12");
    expect(button).not.toHaveClass("h-9");
  });
});
