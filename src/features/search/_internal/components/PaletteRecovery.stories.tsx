import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, fn, waitFor, within } from "storybook/test";

import { PaletteRecovery } from "@/features/search/_internal/components/PaletteRecovery";

// What Cmd+K opens when the palette's chunk could not load.
const meta = {
  component: PaletteRecovery,
  args: {
    partProps: { isOpen: true, onClose: fn(), onReturnFocus: fn() },
    part: null,
    hasFailed: true,
    onRetry: fn(),
  },
} satisfies Meta<typeof PaletteRecovery>;

export default meta;
type Story = StoryObj<typeof meta>;

// The axe check reads the screen as the step leaves it, so the dialog must
// have finished its animation.
async function settledDialog(canvasElement: HTMLElement) {
  const dialog = await within(canvasElement.ownerDocument.body).findByRole(
    "dialog",
    { name: "Search" },
  );
  await waitFor(() => expect(dialog.getAnimations()).toHaveLength(0));
  return dialog;
}

export const Failed: Story = {
  play: async ({ canvasElement }) => {
    const dialog = await settledDialog(canvasElement);
    await expect(
      within(dialog).getByRole("button", { name: "Try again" }),
    ).toBeVisible();
  },
};

export const Loading: Story = {
  args: { hasFailed: false },
  play: async ({ canvasElement }) => {
    const dialog = await settledDialog(canvasElement);
    await expect(within(dialog).getByRole("status")).toBeInTheDocument();
  },
};
