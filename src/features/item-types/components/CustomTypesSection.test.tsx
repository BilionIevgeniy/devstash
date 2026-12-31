import { startTransition, useState } from "react";
import { act, render, screen, waitFor } from "../../../../test/intl";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import type { CustomTypeRow } from "@/features/item-types/types";
import type { ActionResult } from "@/lib/errors/action-result";

const { createCustomType, updateCustomType, deleteCustomType, toast } =
  vi.hoisted(() => ({
    createCustomType: vi.fn(),
    updateCustomType: vi.fn(),
    deleteCustomType: vi.fn(),
    toast: { success: vi.fn(), error: vi.fn() },
  }));
vi.mock("@/features/item-types/actions/custom-type", () => ({
  createCustomType,
  updateCustomType,
  deleteCustomType,
}));
vi.mock("next/navigation", () => ({
  unstable_isUnrecognizedActionError: () => false,
  unstable_rethrow: vi.fn(),
}));
vi.mock("sonner", () => ({ toast }));

import { CustomTypesSection } from "@/features/item-types/components/CustomTypesSection";
import { expectPending } from "../../../../test/pending";

const RECIPES: CustomTypeRow = {
  id: "t1",
  name: "Recipes",
  slug: "recipes",
  icon: "Code",
  color: "#3b82f6",
  itemCount: 0,
};
const SAVED: ActionResult = { success: true, data: null, error: null };

describe("CustomTypesSection", () => {
  it("creates a type with the chosen icon and color, then syncs and confirms", async () => {
    const answer = Promise.withResolvers<ActionResult>();
    createCustomType.mockReturnValue(answer.promise);
    const sync = vi.fn().mockResolvedValue(undefined);
    const user = userEvent.setup();
    render(<CustomTypesSection types={[]} isPro sync={sync} />);

    await user.click(screen.getByRole("button", { name: "New type" }));
    await user.type(screen.getByLabelText("Name"), "Recipes");
    await user.click(screen.getByRole("radio", { name: "Terminal" }));
    await user.click(screen.getByRole("radio", { name: "Red" }));
    await user.click(screen.getByRole("button", { name: "Create" }));

    expectPending(screen.getByRole("button", { name: "Creating…" }));
    await act(async () => answer.resolve(SAVED));
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    expect(createCustomType).toHaveBeenCalledWith({
      name: "Recipes",
      icon: "Terminal",
      color: "#ef4444",
    });
    expect(sync).toHaveBeenCalled();
    expect(toast.success).toHaveBeenCalledWith("Type created");
  });

  it("keeps the dialog and the input open when the save is refused", async () => {
    createCustomType.mockResolvedValue({
      success: false,
      data: null,
      error: "typeNameTaken",
    });
    const user = userEvent.setup();
    render(<CustomTypesSection types={[RECIPES]} isPro />);

    await user.click(screen.getByRole("button", { name: "New type" }));
    await user.type(screen.getByLabelText("Name"), "recipes");
    await user.click(screen.getByRole("button", { name: "Create" }));

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        "You already have a type with this name",
      ),
    );
    expect(screen.getByLabelText("Name")).toHaveValue("recipes");
  });

  it("does not offer a delete of a type that still has items", async () => {
    const user = userEvent.setup();
    render(<CustomTypesSection types={[{ ...RECIPES, itemCount: 2 }]} isPro />);

    await user.click(screen.getByRole("button", { name: "Delete Recipes" }));
    expect(screen.getByText(/still has 2 items/)).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Delete" }),
    ).not.toBeInTheDocument();
  });

  it("lets a former Pro user delete but not create or edit", () => {
    render(<CustomTypesSection types={[RECIPES]} isPro={false} />);

    expect(
      screen.getByRole("button", { name: "Delete Recipes" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Edit Recipes" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "New type" }),
    ).not.toBeInTheDocument();
  });

  it("shows a Free user with no types the way to upgrade", () => {
    render(<CustomTypesSection types={[]} isPro={false} />);

    expect(
      screen.getByRole("link", { name: "Upgrade to Pro" }),
    ).toHaveAttribute("href", "/upgrade");
  });

  describe("the focus after a delete", () => {
    const typeNamed = (name: string): CustomTypeRow => ({
      ...RECIPES,
      id: name,
      name,
      slug: name.toLowerCase(),
    });

    // The refreshed page: the deleted row goes in the transition of the save,
    // as after the action's refresh.
    function Settings({ names, isPro }: { names: string[]; isPro: boolean }) {
      const [types, setTypes] = useState(() => names.map(typeNamed));
      return (
        <CustomTypesSection
          types={types}
          isPro={isPro}
          sync={async () => {
            const id: unknown = deleteCustomType.mock.lastCall?.[0];
            startTransition(() =>
              setTypes((rows) => rows.filter((row) => row.id !== id)),
            );
          }}
        />
      );
    }

    async function deleteByKeyboard(name: string) {
      deleteCustomType.mockResolvedValue(SAVED);
      const user = userEvent.setup();
      screen.getByRole("button", { name: `Delete ${name}` }).focus();
      await user.keyboard("{Enter}");
      screen.getByRole("button", { name: "Delete" }).focus();
      await user.keyboard("{Enter}");
      await waitFor(() =>
        expect(toast.success).toHaveBeenCalledWith("Type deleted"),
      );
    }

    it.each([
      { gone: "First", next: "Second", from: "the next type" },
      { gone: "Third", next: "Second", from: "the one before the last" },
    ])("goes to $from", async ({ gone, next }) => {
      render(<Settings names={["First", "Second", "Third"]} isPro />);
      await deleteByKeyboard(gone);

      expect(screen.queryByRole("link", { name: gone })).toBeNull();
      expect(screen.getByRole("link", { name: next })).toHaveFocus();
    });

    it.each([true, false])(
      "goes to the title when no type is left (Pro: %s)",
      async (isPro) => {
        render(<Settings names={["Only"]} isPro={isPro} />);
        await deleteByKeyboard("Only");

        expect(screen.queryByRole("link", { name: "Only" })).toBeNull();
        expect(
          screen.getByRole("heading", { name: /Custom types/ }),
        ).toHaveFocus();
      },
    );

    it("is not taken back by a button that has yet to leave", async () => {
      render(
        <CustomTypesSection types={["First", "Second"].map(typeNamed)} isPro />,
      );
      await deleteByKeyboard("First");
      expect(screen.getByRole("link", { name: "Second" })).toHaveFocus();
    });

    it("returns to the button when the delete is cancelled", async () => {
      const user = userEvent.setup();
      render(<Settings names={["First", "Second"]} isPro />);
      const button = screen.getByRole("button", { name: "Delete First" });
      await user.click(button);
      await user.click(screen.getByRole("button", { name: "Cancel" }));
      await waitFor(() => expect(button).toHaveFocus());
    });
  });
});
