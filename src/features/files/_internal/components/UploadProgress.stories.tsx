import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, fn } from "storybook/test";

import { UploadProgress } from "@/features/files/_internal/components/UploadProgress";

const meta = {
  component: UploadProgress,
  args: {
    file: new File(["x".repeat(2000)], "architecture.pdf"),
    kind: "file",
    progress: 40,
    onRemove: fn(),
  },
} satisfies Meta<typeof UploadProgress>;

export default meta;
type Story = StoryObj<typeof meta>;

// Half way: in the app this lasts a moment. The axe check reads the bar's name.
export const Uploading: Story = {
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole("progressbar", { name: "Upload of architecture.pdf" }),
    ).toHaveAttribute("aria-valuenow", "40");
  },
};
