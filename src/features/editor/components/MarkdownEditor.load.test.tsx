import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { expect, it, vi } from "vitest";

import { render, screen } from "../../../../test/intl";

// Its own file: the preview's chunk is loaded once per module graph, so a
// failed load can only be staged before any other test has loaded it.
const { chunk } = vi.hoisted(() => ({ chunk: { isReachable: false } }));

vi.mock("@/lib/observability/logger", () => ({
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() },
}));
vi.mock(
  "@/features/editor/_internal/components/MarkdownPreview",
  async (importActual) => {
    if (!chunk.isReachable) throw new Error("Failed to fetch chunk");
    return importActual();
  },
);

import { MarkdownEditor } from "@/features/editor/components/MarkdownEditor";

function Form() {
  const [value, setValue] = useState("");
  return <MarkdownEditor value={value} onChange={setValue} />;
}

it("keeps the text when the preview's chunk does not load, shows it as source, and previews it after Try again", async () => {
  const user = userEvent.setup();
  render(<Form />);
  await user.type(screen.getByRole("textbox", { name: "Content" }), "# Plan");

  await user.click(screen.getByRole("tab", { name: "Preview" }));

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "The preview couldn't load, so this is the source.",
  );
  expect(screen.getByText("# Plan", { selector: "p" })).toBeInTheDocument();
  await user.click(screen.getByRole("tab", { name: "Write" }));
  expect(screen.getByRole("textbox", { name: "Content" })).toHaveValue(
    "# Plan",
  );

  await user.click(screen.getByRole("tab", { name: "Preview" }));
  const retry = await screen.findByRole("button", { name: "Try again" });
  chunk.isReachable = true;
  await user.click(retry);

  const heading = await screen.findByRole("heading", { name: "Plan" });
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  // The button that had the focus is gone; the focus stayed at the preview.
  expect(document.activeElement).not.toBe(document.body);
  expect(document.activeElement).toContainElement(heading);
});
