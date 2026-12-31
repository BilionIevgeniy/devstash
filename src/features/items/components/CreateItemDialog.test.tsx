import { Activity } from "react";
import { act, render, screen, waitFor } from "../../../../test/intl";
import userEvent from "@testing-library/user-event";
import type { ComponentProps } from "react";
import { beforeAll, describe, expect, it, vi } from "vitest";

import type { ItemFields } from "@/features/items/_internal/components/fields/ItemFields";
import type { ActionResult } from "@/lib/errors/action-result";

import { CatchBoundary } from "../../../../test/catch-boundary";
import { expectPending } from "../../../../test/pending";

const { createItem, toast, rethrow } = vi.hoisted(() => ({
  createItem: vi.fn(),
  toast: { success: vi.fn(), error: vi.fn() },
  rethrow: vi.fn(),
}));
vi.mock("@/features/items/actions/item", () => ({ createItem }));
vi.mock("next/navigation", () => ({
  unstable_isUnrecognizedActionError: () => false,
  unstable_rethrow: rethrow,
}));
vi.mock("sonner", () => ({ toast }));
// The real fields pull in the editors. The probe keeps only the title, which
// is all a snippet needs to be sent, and an accepted AI summary, which hands
// the form what ItemFields would (ADR 0027).
vi.mock("@/features/items/_internal/components/fields/ItemFields", () => ({
  ItemFields: ({
    values,
    onChange,
    acceptedAi,
  }: ComponentProps<typeof ItemFields>) => (
    <>
      <label>
        Title
        <input
          value={values.title}
          onChange={(event) => onChange("title", event.target.value)}
        />
      </label>
      <button
        type="button"
        onClick={() => {
          onChange("description", "A summary.");
          acceptedAi.acceptDescription("A summary.");
          onChange("tags", "mine, react");
          acceptedAi.acceptTag("react");
        }}
      >
        Accept AI
      </button>
    </>
  ),
}));
// The real select fetches the user's collections, and the file field loads
// the upload action and its session chain; a snippet has no file.
vi.mock(
  "@/features/items/_internal/components/fields/CollectionSelect",
  () => ({
    CollectionSelect: () => null,
  }),
);
vi.mock("@/features/items/_internal/components/fields/ItemFileField", () => ({
  ItemFileField: () => null,
}));

import { CreateItemDialog } from "@/features/items/components/CreateItemDialog";

// The dialog loads its form with import() when it opens. On a cold transform
// cache (every CI run, the first local run after an install) that chunk can
// take longer than the one second a findBy waits, so it is loaded here first,
// where the hook has time; the dialog's own import() then finds it in the
// module cache. The lazy load itself is tested in CreateItemDialog.load.test.tsx.
beforeAll(async () => {
  await import("@/features/items/_internal/components/form/CreateItemForm");
});

const CREATED: ActionResult = { success: true, data: null, error: null };

async function openAndSubmit(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole("button", { name: "New Snippet" }));
  await user.type(await screen.findByLabelText("Title"), "ls -la");
  await user.click(screen.getByRole("button", { name: "Create" }));
}

function renderDialog() {
  render(<CreateItemDialog defaultType="snippet" isPro={false} />);
}

// The behaviour the shared dialog hook must keep (characterization).
describe("CreateItemDialog", () => {
  it("closes on success and only then confirms with a toast", async () => {
    const answer = Promise.withResolvers<ActionResult>();
    createItem.mockReturnValue(answer.promise);
    const user = userEvent.setup();
    renderDialog();

    await openAndSubmit(user);
    expect(toast.success).not.toHaveBeenCalled();
    await act(async () => answer.resolve(CREATED));

    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    expect(toast.success).toHaveBeenCalledExactlyOnceWith("Item created");
    expect(createItem).toHaveBeenCalledWith(
      expect.objectContaining({ typeName: "snippet", title: "ls -la" }),
    );
  });

  it("cannot be closed with Esc while the request runs", async () => {
    const answer = Promise.withResolvers<ActionResult>();
    createItem.mockReturnValue(answer.promise);
    const user = userEvent.setup();
    renderDialog();

    await openAndSubmit(user);
    await user.keyboard("{Escape}");

    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expectPending(screen.getByRole("button", { name: "Creating…" }));
    // React holds later transitions behind one that never ends: settle it,
    // with a failure, so no close and no toast run into the next test.
    await act(async () =>
      answer.resolve({ success: false, data: null, error: "generic" }),
    );
  });

  it("keeps the form and the input open on a failure, with the error", async () => {
    createItem.mockResolvedValue({
      success: false,
      data: null,
      error: "itemLimitReached",
      params: { limit: 50 },
    });
    const user = userEvent.setup();
    renderDialog();

    await openAndSubmit(user);

    expect(toast.error).toHaveBeenCalledExactlyOnceWith(
      "You have reached the Free plan's limit of 50 items. Upgrade to Pro for unlimited items.",
    );
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByLabelText("Title")).toHaveValue("ls -la");
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("lets a sign-in redirect go on, with no error toast", async () => {
    const redirect = new Error("NEXT_REDIRECT");
    createItem.mockRejectedValue(redirect);
    rethrow.mockImplementation((error: unknown) => {
      if (error === redirect) throw error;
    });
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const user = userEvent.setup();
    render(
      <CatchBoundary>
        <CreateItemDialog defaultType="snippet" isPro={false} />
      </CatchBoundary>,
    );

    await openAndSubmit(user);

    expect(
      await screen.findByText("Caught: NEXT_REDIRECT"),
    ).toBeInTheDocument();
    expect(toast.error).not.toHaveBeenCalled();
  });
});

describe("CreateItemDialog in a route that was left", () => {
  it("is closed when the route shows again", async () => {
    const user = userEvent.setup();
    const route = (mode: "visible" | "hidden") => (
      <Activity mode={mode}>
        <CreateItemDialog defaultType="snippet" isPro={false} />
      </Activity>
    );
    const { rerender } = render(route("visible"));
    await user.click(screen.getByRole("button", { name: "New Snippet" }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    rerender(route("hidden"));
    rerender(route("visible"));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});

describe("CreateItemDialog AI claims", () => {
  it("sends the summary and the tags accepted from the AI as claims", async () => {
    createItem.mockResolvedValue(CREATED);
    const user = userEvent.setup();
    renderDialog();

    await user.click(screen.getByRole("button", { name: "New Snippet" }));
    await user.type(await screen.findByLabelText("Title"), "ls -la");
    await user.click(screen.getByRole("button", { name: "Accept AI" }));
    await user.click(screen.getByRole("button", { name: "Create" }));

    await waitFor(() => expect(createItem).toHaveBeenCalled());
    expect(createItem.mock.calls[0][0].aiGenerated).toEqual({
      description: true,
      content: false,
      tags: ["react"],
    });
  });
});
