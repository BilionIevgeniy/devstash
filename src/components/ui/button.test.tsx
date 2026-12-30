import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent } from "@/components/ui/dialog";
import { DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { expectPending } from "../../../test/pending";

describe("a Button that waits", () => {
  it("keeps the focus and ignores a second press", async () => {
    const onPress = vi.fn();
    const user = userEvent.setup();
    function Save() {
      const [pending, setPending] = useState(false);
      return (
        <Button
          pending={pending}
          onClick={() => {
            onPress();
            setPending(true);
          }}
        >
          Save
        </Button>
      );
    }
    render(<Save />);
    const button = screen.getByRole("button", { name: "Save" });

    button.focus();
    await user.keyboard("{Enter}");
    expectPending(button);
    expect(button).toHaveFocus();

    await user.keyboard("{Enter} ");
    await user.click(button);
    expect(onPress).toHaveBeenCalledOnce();
  });

  it("holds its form back, also for Enter in a field", async () => {
    const onSubmit = vi.fn((event: React.SubmitEvent) =>
      event.preventDefault(),
    );
    const user = userEvent.setup();
    const form = (pending: boolean) => (
      <form onSubmit={onSubmit}>
        <input aria-label="Name" />
        <Button type="submit" pending={pending}>
          Save
        </Button>
      </form>
    );
    const { rerender } = render(form(false));
    await user.type(screen.getByLabelText("Name"), "a{Enter}");
    expect(onSubmit).toHaveBeenCalledOnce();

    rerender(form(true));
    await user.type(screen.getByLabelText("Name"), "b{Enter}");
    await user.click(screen.getByRole("button"));
    expect(onSubmit).toHaveBeenCalledOnce();
  });

  it("does not close the dialog it cancels", async () => {
    const onOpenChange = vi.fn();
    const user = userEvent.setup();
    render(
      <Dialog open onOpenChange={onOpenChange}>
        <DialogContent showCloseButton={false}>
          <DialogTitle>New type</DialogTitle>
          <DialogDescription>Its name and icon.</DialogDescription>
          <DialogClose asChild>
            <Button pending>Cancel</Button>
          </DialogClose>
        </DialogContent>
      </Dialog>,
    );

    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onOpenChange).not.toHaveBeenCalled();
  });
});

describe("an AlertDialogAction that waits", () => {
  it("neither acts again nor closes the dialog", async () => {
    const onConfirm = vi.fn();
    const onOpenChange = vi.fn();
    const user = userEvent.setup();
    render(
      <AlertDialog open onOpenChange={onOpenChange}>
        <AlertDialogContent>
          <AlertDialogTitle>Delete item?</AlertDialogTitle>
          <AlertDialogDescription>This stays deleted.</AlertDialogDescription>
          <AlertDialogAction pending onClick={onConfirm}>
            Deleting…
          </AlertDialogAction>
        </AlertDialogContent>
      </AlertDialog>,
    );
    const button = screen.getByRole("button", { name: "Deleting…" });

    expectPending(button);
    await user.click(button);
    button.focus();
    await user.keyboard("{Enter}");
    expect(onConfirm).not.toHaveBeenCalled();
    expect(onOpenChange).not.toHaveBeenCalled();
  });
});
