import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Button } from "./button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "./dialog";
import { Input } from "./input";

function Confirmation() {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button>Delete</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Delete the endpoint?</DialogTitle>
          <DialogDescription>Its webhooks are refused from now on.</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Cancel</Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

describe("Dialog", () => {
  it("opens as a modal dialog named by its title and described by its description", () => {
    render(<Confirmation />);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Delete" }));

    const dialog = screen.getByRole("dialog", { name: "Delete the endpoint?" });
    expect(dialog).toHaveAccessibleDescription("Its webhooks are refused from now on.");
    expect(dialog).toContainElement(document.activeElement as HTMLElement);
  });

  it("closes with Cancel and with Escape, giving focus back to the trigger", async () => {
    render(<Confirmation />);
    const trigger = screen.getByRole("button", { name: "Delete" });

    // A real click focuses the button first; fireEvent does not.
    trigger.focus();
    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    await waitFor(() => {
      expect(trigger).toHaveFocus();
    });

    fireEvent.click(trigger);
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});

describe("Input", () => {
  it("renders a text box with its label and marks an invalid value", () => {
    render(
      <label>
        Name
        <Input aria-invalid="true" defaultValue="x" />
      </label>,
    );

    const input = screen.getByRole("textbox", { name: "Name" });
    expect(input).toHaveAttribute("data-slot", "input");
    expect(input).toBeInvalid();
  });
});
