import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, fn, userEvent, within } from "storybook/test";

import { PreviewRecovery } from "@/features/editor/_internal/components/PreviewRecovery";

// What a preview shows when its chunk could not load: a state the app reaches
// only on a failed request.
const meta = {
  component: PreviewRecovery,
  decorators: [
    (Story) => (
      <div className="max-w-2xl rounded-md border bg-card p-4">
        <Story />
      </div>
    ),
  ],
  args: {
    partProps: { value: "# Release plan\n\n- [x] Build\n- [ ] Ship" },
    part: null,
    hasFailed: true,
    onRetry: fn(),
  },
} satisfies Meta<typeof PreviewRecovery>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Failed: Story = {
  play: async ({ args, canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText(/# Release plan/)).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: "Try again" }));
    await expect(args.onRetry).toHaveBeenCalledOnce();
  },
};

export const Loading: Story = { args: { hasFailed: false } };
