import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { toast } from "sonner";
import { expect, waitFor, within } from "storybook/test";

import { AppToaster } from "@/components/common/providers/AppToaster";

// The toaster itself is in the decorator of every story (.storybook/preview.tsx),
// so the story renders the page under it and shows the toast.
const MESSAGE = "Signing out failed. You may still be signed in.";

const meta = {
  component: AppToaster,
  render: () => <p>The page under the toast</p>,
} satisfies Meta<typeof AppToaster>;

export default meta;
type Story = StoryObj<typeof meta>;

// A failure that must be read: it stays until it is closed.
export const FailureThatStays: Story = {
  play: async ({ canvasElement }) => {
    toast.error(MESSAGE, {
      duration: Infinity,
      closeButton: true,
    });
    const body = within(canvasElement.ownerDocument.body);
    const close = await body.findByRole("button", {
      name: "Close notification",
    });
    // The scan comes next: the toast must have finished sliding in.
    await waitFor(async () => {
      const shown = close.closest("[data-sonner-toast]");
      await expect(shown).toHaveAttribute("data-mounted", "true");
      await expect(shown?.getAnimations({ subtree: true })).toEqual([]);
    });
  },
};

export const FailureThatStaysLight: Story = {
  ...FailureThatStays,
  globals: { theme: "light" },
};
