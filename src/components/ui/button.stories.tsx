import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { Plus } from "lucide-react";
import { expect, fn, userEvent, within } from "storybook/test";

import { Button } from "@/components/ui/button";

const meta = {
  component: Button,
  args: { children: "Save" },
  argTypes: {
    variant: {
      control: "select",
      options: [
        "default",
        "outline",
        "secondary",
        "ghost",
        "destructive",
        "link",
      ],
    },
    size: {
      control: "select",
      options: ["default", "xs", "sm", "lg"],
    },
  },
} satisfies Meta<typeof Button>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Variants: Story = {
  render: (args) => (
    <div className="flex flex-wrap gap-2">
      <Button {...args}>Default</Button>
      <Button {...args} variant="outline">
        Outline
      </Button>
      <Button {...args} variant="secondary">
        Secondary
      </Button>
      <Button {...args} variant="ghost">
        Ghost
      </Button>
      <Button {...args} variant="destructive">
        Delete
      </Button>
      <Button {...args} variant="link">
        Link
      </Button>
    </div>
  ),
};

export const WithIcon: Story = {
  args: {
    children: (
      <>
        <Plus data-icon="inline-start" aria-hidden />
        New item
      </>
    ),
  },
};

// An icon-only button gets its name from aria-label, which the a11y check
// requires.
export const IconOnly: Story = {
  argTypes: {
    size: { options: ["icon", "icon-xs", "icon-sm", "icon-lg"] },
  },
  args: {
    size: "icon",
    "aria-label": "New item",
    children: <Plus aria-hidden />,
  },
};

// For what is not available, such as a form with an empty required field. A
// button whose request runs is `pending`, below.
export const Disabled: Story = {
  args: { disabled: true },
};

// Its request runs: the button keeps the keyboard focus and ignores a press.
export const Pending: Story = {
  args: { pending: true, children: "Saving…", onClick: fn() },
  play: async ({ canvasElement, args }) => {
    const button = within(canvasElement).getByRole("button", {
      name: "Saving…",
    });
    button.focus();
    await userEvent.keyboard("{Enter}");
    await expect(button).toHaveAttribute("aria-disabled", "true");
    await expect(button).not.toHaveAttribute("disabled");
    await expect(button).toHaveFocus();
    await expect(args.onClick).not.toHaveBeenCalled();
  },
};
