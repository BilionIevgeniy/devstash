import { render, screen, waitFor } from "../../../../../../test/intl";
import userEvent from "@testing-library/user-event";
import { startTransition, useState, type ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

import type { ItemDetailJson } from "@/features/items/types";

const { replaceItemContent, toastError, toastSuccess } = vi.hoisted(() => ({
  replaceItemContent: vi.fn(),
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
}));
vi.mock("@/features/items/actions/item", () => ({ replaceItemContent }));
vi.mock("sonner", () => ({
  toast: { error: toastError, success: toastSuccess },
}));
vi.mock("next/navigation", () => ({
  unstable_isUnrecognizedActionError: () => false,
  unstable_rethrow: vi.fn(),
}));
vi.mock("@/features/editor/components/MarkdownEditor", () => ({
  MarkdownEditor: ({ value }: { value: string }) => <p>{value}</p>,
}));

// A probe of the optimizer's contract (AiPromptOptimizer's onAccept): the
// accept bar stays until the step that shows the saved item has run, in the
// same transition as the reset that takes the bar away.
vi.mock("@/features/ai/components/AiPromptOptimizer", () => ({
  AiPromptOptimizer: function OptimizerProbe({
    onAccept,
    children,
  }: {
    onAccept: (prompt: string) => Promise<(() => void) | null>;
    children: (slots: {
      headerActions: ReactNode;
      view: ReactNode | undefined;
      copyValue: string | undefined;
      copyLabel: string | undefined;
    }) => ReactNode;
  }) {
    const [isAnswer, setIsAnswer] = useState(true);
    function accept() {
      startTransition(async () => {
        const showSaved = await onAccept("Better prompt");
        if (!showSaved) return;
        startTransition(() => {
          showSaved();
          setIsAnswer(false);
        });
      });
    }
    return (
      <>
        {children({
          headerActions: null,
          view: undefined,
          copyValue: undefined,
          copyLabel: undefined,
        })}
        {isAnswer && (
          <button type="button" onClick={accept}>
            Accept
          </button>
        )}
      </>
    );
  },
}));

import { PromptContent } from "@/features/items/_internal/components/drawer/PromptContent";

const SAVED = { id: "item-1", content: "Better prompt" } as ItemDetailJson;

describe("PromptContent", () => {
  it("shows its toast only once the accept bar has gone", async () => {
    const barOnScreen: boolean[] = [];
    toastSuccess.mockImplementation(() =>
      barOnScreen.push(
        screen.queryByRole("button", { name: "Accept" }) !== null,
      ),
    );
    replaceItemContent.mockResolvedValue({
      success: true,
      data: SAVED,
      error: null,
    });
    const onSaved = vi.fn();
    const user = userEvent.setup();
    render(
      <PromptContent
        itemId="item-1"
        title="A prompt"
        prompt="Old prompt"
        canUseAi
        onSaved={onSaved}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Accept" }));

    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(SAVED));
    await waitFor(() => expect(barOnScreen).toEqual([false]));
  });
});
