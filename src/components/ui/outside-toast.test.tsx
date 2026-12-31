import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";

// The toaster as sonner draws it: a list outside every dialog.
function Page({ onOpenChange }: { onOpenChange: (open: boolean) => void }) {
  return (
    <>
      <ol data-sonner-toaster className="pointer-events-auto">
        <li>
          <button type="button">Close notification</button>
        </li>
      </ol>
      <button type="button">Elsewhere</button>
      <Dialog open onOpenChange={onOpenChange}>
        <DialogContent aria-describedby={undefined}>
          <DialogTitle>New note</DialogTitle>
        </DialogContent>
      </Dialog>
    </>
  );
}

describe("a dialog under a toast", () => {
  // Radix sets `pointer-events: none` on the body while a modal is open.
  const user = userEvent.setup({ pointerEventsCheck: 0 });

  it("stays open when the toast is clicked, and still closes from elsewhere", async () => {
    const onOpenChange = vi.fn();
    render(<Page onOpenChange={onOpenChange} />);

    await user.click(screen.getByText("Close notification"));
    expect(onOpenChange).not.toHaveBeenCalled();

    await user.click(screen.getByText("Elsewhere"));
    expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false);
  });

  it("is the same for a sheet", async () => {
    const onOpenChange = vi.fn();
    render(
      <>
        <ol data-sonner-toaster>
          <li>Saved</li>
        </ol>
        <Sheet open onOpenChange={onOpenChange}>
          <SheetContent aria-describedby={undefined}>
            <SheetTitle>Item</SheetTitle>
          </SheetContent>
        </Sheet>
      </>,
    );

    await user.click(screen.getByText("Saved"));

    expect(onOpenChange).not.toHaveBeenCalled();
  });
});
