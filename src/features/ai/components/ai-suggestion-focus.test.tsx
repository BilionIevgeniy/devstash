import { useState } from "react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { act, render, screen } from "../../../../test/intl";

const { generateAutoTags, generateSummary } = vi.hoisted(() => ({
  generateAutoTags: vi.fn(),
  generateSummary: vi.fn(),
}));
vi.mock("@/features/ai/actions/auto-tags", () => ({ generateAutoTags }));
vi.mock("@/features/ai/actions/summary", () => ({ generateSummary }));
vi.mock("sonner", () => ({ toast: { error: vi.fn(), info: vi.fn() } }));

import { AiDescriptionSummary } from "@/features/ai/components/AiDescriptionSummary";
import { AiTagSuggestions } from "@/features/ai/components/AiTagSuggestions";
import { fail, ok, type ActionResult } from "@/lib/errors/action-result";
import { expectReady } from "../../../../test/pending";

// Both suggestions of an item form, as ItemFields composes them.
function Form() {
  const [tags, setTags] = useState(["react"]);
  return (
    <>
      <input aria-label="Title" />
      <AiDescriptionSummary
        title="useDebounce"
        content=""
        currentValue=""
        onAccept={() => {}}
      >
        {(action) => action}
      </AiDescriptionSummary>
      <AiTagSuggestions
        title="useDebounce"
        content=""
        hasTag={(tag) => tags.includes(tag)}
        onAccept={(tag) => {
          setTags((current) => [...current, tag]);
          return true;
        }}
      >
        {(action) => action}
      </AiTagSuggestions>
    </>
  );
}

const button = (name: string) => screen.getByRole("button", { name });
const forDescription = () =>
  screen.getByRole("button", { name: /for description$/ });
const forTags = () => screen.getByRole("button", { name: /for tags$/ });

// jsdom takes the focus from a disabled button only on a later frame, so the
// answer waits longer than that.
const settle = () =>
  act(() => new Promise<void>((resolve) => setTimeout(resolve, 50)));

describe("the focus after an AI suggestion", () => {
  let summary: PromiseWithResolvers<ActionResult<string>>;
  let tags: PromiseWithResolvers<ActionResult<string[]>>;

  beforeEach(() => {
    summary = Promise.withResolvers();
    tags = Promise.withResolvers();
    generateSummary.mockReturnValue(summary.promise);
    generateAutoTags.mockReturnValue(tags.promise);
  });

  it("goes to Accept with a summary, which is enabled by then", async () => {
    render(<Form />);
    await userEvent.click(forDescription());
    await settle();

    await act(async () => summary.resolve(ok("A debounce hook.")));

    expectReady(button("Accept"));
    expect(button("Accept")).toHaveFocus();
  });

  it("goes to the first new tag", async () => {
    render(<Form />);
    await userEvent.click(forTags());
    await settle();

    await act(async () => tags.resolve(ok(["react", "hooks"])));

    expect(button("Add tag hooks")).toHaveFocus();
  });

  it("stays on the button when no tag is new", async () => {
    render(<Form />);
    await userEvent.click(forTags());
    await settle();

    await act(async () => tags.resolve(ok(["react"])));

    expect(forTags()).toHaveFocus();
  });

  it("stays on the button after a failure, which can be tried again", async () => {
    render(<Form />);
    await userEvent.click(forDescription());
    await settle();

    await act(async () => summary.resolve(fail("aiBusy")));

    expect(forDescription()).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    expect(generateSummary).toHaveBeenCalledTimes(2);
  });

  it("does not ask twice while a request runs", async () => {
    render(<Form />);
    await userEvent.click(forDescription());
    await userEvent.click(forDescription());

    expect(generateSummary).toHaveBeenCalledOnce();
    await act(async () => summary.resolve(fail("aiBusy")));
  });

  it("leaves a user who went on typing where they are", async () => {
    render(<Form />);
    await userEvent.click(forDescription());
    await userEvent.click(screen.getByLabelText("Title"));

    await act(async () => summary.resolve(ok("A debounce hook.")));

    expectReady(button("Accept"));
    expect(screen.getByLabelText("Title")).toHaveFocus();
  });

  it("shows the tags while the summary still runs", async () => {
    render(<Form />);
    await userEvent.click(forTags());
    await userEvent.click(forDescription());

    await act(async () => tags.resolve(ok(["hooks"])));

    expect(button("Add tag hooks")).toBeVisible();
    expect(forTags()).not.toHaveAttribute("aria-disabled", "true");
    expect(forDescription()).toHaveAttribute("aria-disabled", "true");
    await act(async () => summary.resolve(ok("A debounce hook.")));
  });
});
