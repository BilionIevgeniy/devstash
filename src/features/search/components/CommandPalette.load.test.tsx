import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { render, screen, waitFor } from "../../../../test/intl";

const { chunk } = vi.hoisted(() => ({
  chunk: { isReachable: false, requests: 0 },
}));

vi.mock("next/navigation", () => ({
  usePathname: () => "/dashboard",
  useRouter: () => ({ push: vi.fn() }),
}));
vi.mock("@/lib/observability/logger", () => ({
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() },
}));
// The chunk of the palette, with a search field that takes the focus as the
// real one does. The real palette has its own test (PaletteResults).
vi.mock("@/features/search/_internal/components/PaletteDialog", async () => {
  chunk.requests += 1;
  if (!chunk.isReachable) throw new Error("Failed to fetch chunk");
  const { Dialog, DialogContent, DialogTitle } =
    await import("@/components/ui/dialog");
  return {
    PaletteDialog: ({
      isOpen,
      onClose,
      onReturnFocus,
    }: {
      isOpen: boolean;
      onClose: () => void;
      onReturnFocus: () => void;
    }) => (
      <Dialog open={isOpen} onOpenChange={onClose}>
        <DialogContent
          aria-describedby={undefined}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            onReturnFocus();
          }}
        >
          <DialogTitle>Search</DialogTitle>
          <input aria-label="Query" />
        </DialogContent>
      </Dialog>
    ),
  };
});

import { CommandPalette } from "@/features/search/components/CommandPalette";

// Hidden from assistive technology while a dialog is open.
const trigger = () =>
  screen.getByRole("button", {
    name: "Search items and collections...",
    hidden: true,
  });

// One story in order: the module graph loads the chunk for good once it comes.
describe("CommandPalette, when its chunk does not load", () => {
  beforeEach(() => {
    render(<CommandPalette />);
  });

  it("leaves the page alone while it is closed, says so once it opens, and Esc gives the focus back", async () => {
    const user = userEvent.setup();
    await waitFor(() => expect(chunk.requests).toBeGreaterThan(0));
    expect(trigger()).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    await user.click(trigger());
    expect(screen.getByRole("dialog", { name: "Search" })).toBeInTheDocument();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Search couldn't load.",
    );

    await user.keyboard("{Escape}");
    await waitFor(() => expect(trigger()).toHaveFocus());
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("brings the palette after Try again, with the focus in its search field", async () => {
    const user = userEvent.setup();
    await user.click(trigger());
    const retry = await screen.findByRole("button", { name: "Try again" });
    chunk.isReachable = true;
    // The focus trap of the palette would hide a detour, so it is watched here.
    const takeFocus = vi.spyOn(trigger(), "focus");
    await user.click(retry);

    const field = await screen.findByRole("textbox", { name: "Query" });
    // Longer than Radix waits before it hands the focus back.
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(field).toHaveFocus();
    expect(takeFocus).not.toHaveBeenCalled();
    expect(screen.getAllByRole("dialog")).toHaveLength(1);
  });

  it("gives the focus to the search button when its opener is hidden by then", async () => {
    const user = userEvent.setup();
    const page = document.createElement("div");
    const row = document.createElement("button");
    page.append(row);
    document.body.append(page);
    row.focus();
    await user.keyboard("{Meta>}k{/Meta}");
    await screen.findByRole("textbox", { name: "Query" });

    page.style.display = "none";
    await user.keyboard("{Escape}");

    await waitFor(() => expect(trigger()).toHaveFocus());
    page.remove();
  });
});
