import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { act, render, screen } from "../../../../test/intl";
import { LoadMore } from "@/components/common/lists/LoadMore";
import { expectPending } from "../../../../test/pending";

// jsdom has no IntersectionObserver: this one lets the test say when the
// sentinel enters or leaves the view.
let observerCallback: IntersectionObserverCallback | null = null;
let observerOptions: IntersectionObserverInit | undefined;

class FakeIntersectionObserver {
  constructor(
    callback: IntersectionObserverCallback,
    options?: IntersectionObserverInit,
  ) {
    observerCallback = callback;
    observerOptions = options;
  }
  observe() {}
  disconnect() {
    observerCallback = null;
  }
}

function setInView(isIntersecting: boolean) {
  act(() => {
    observerCallback?.(
      [{ isIntersecting } as IntersectionObserverEntry],
      {} as IntersectionObserver,
    );
  });
}

interface Props {
  rowCount?: number;
  hasMore?: boolean;
  isLoading?: boolean;
  pageCount?: number;
  failed?: boolean;
}

const onLoad = vi.fn();
const onFocusRow = vi.fn();

function ui({
  rowCount = 30,
  hasMore = true,
  isLoading = false,
  pageCount = Math.ceil(rowCount / 30),
  failed = false,
}: Props = {}) {
  return (
    <LoadMore
      rowCount={rowCount}
      hasMore={hasMore}
      isLoading={isLoading}
      pageCount={pageCount}
      failed={failed}
      onLoad={onLoad}
      onFocusRow={onFocusRow}
    />
  );
}

beforeEach(() => {
  vi.stubGlobal("IntersectionObserver", FakeIntersectionObserver);
});

afterEach(() => {
  vi.unstubAllGlobals();
  observerCallback = null;
  observerOptions = undefined;
});

describe("LoadMore", () => {
  // With the window as the root, a <main> that scrolls clips the sentinel and
  // the margin has no effect.
  it("watches the end of the list in the <main> that scrolls it", () => {
    render(<main>{ui()}</main>);

    expect(observerOptions?.root).toBe(screen.getByRole("main"));
    expect(observerOptions?.rootMargin).toBe("400px");
  });

  it("watches it in the window where no <main> is around it", () => {
    render(ui());

    expect(observerOptions?.root).toBeNull();
  });

  it("asks for the next page when the end of the list comes into view", () => {
    render(ui());

    setInView(true);

    expect(onLoad).toHaveBeenCalledOnce();
  });

  // The browser reports where the end is only after the new rows are on the
  // page, so what it said before them does not count.
  it("asks for one page when the new rows push the end out of view", () => {
    const { rerender } = render(ui());
    setInView(true);
    rerender(ui({ isLoading: true }));

    rerender(ui({ rowCount: 60 }));
    setInView(false);

    expect(onLoad).toHaveBeenCalledOnce();
  });

  it("asks again when the end is still in view under the new rows", () => {
    const { rerender } = render(ui());
    setInView(true);
    rerender(ui({ isLoading: true }));

    rerender(ui({ rowCount: 60 }));
    setInView(true);

    expect(onLoad).toHaveBeenCalledTimes(2);
  });

  it("asks for nothing while a page loads", () => {
    const { rerender } = render(ui());
    setInView(true);
    rerender(ui({ isLoading: true }));

    setInView(true);

    expect(onLoad).toHaveBeenCalledOnce();
  });

  it("does not ask on its own after a failed page, and offers Try again", async () => {
    const user = userEvent.setup();
    const { rerender } = render(ui());
    setInView(true);
    rerender(ui({ isLoading: true }));
    rerender(ui({ failed: true }));
    setInView(true);

    expect(onLoad).toHaveBeenCalledOnce();
    expect(screen.getByText("Couldn't load more items.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(onLoad).toHaveBeenCalledTimes(2);
  });

  it("shows the pending state on the button while a page loads", () => {
    render(ui({ isLoading: true }));

    expectPending(screen.getByRole("button", { name: "Loading…" }));
  });

  it("gives the focus to the first new row after a load the button asked for, and announces it", async () => {
    const user = userEvent.setup();
    const { rerender } = render(ui());

    await user.click(screen.getByRole("button", { name: "Load more" }));
    rerender(ui({ isLoading: true }));
    rerender(ui({ rowCount: 45, hasMore: false }));

    expect(onFocusRow).toHaveBeenCalledExactlyOnceWith(30);
    expect(screen.getByRole("status")).toHaveTextContent(
      "15 more items loaded",
    );
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("moves no focus after a load the scroll asked for", () => {
    const { rerender } = render(ui());
    setInView(true);
    rerender(ui({ isLoading: true }));

    rerender(ui({ rowCount: 60 }));

    expect(onFocusRow).not.toHaveBeenCalled();
  });

  it("speaks every page of the same size, also when the next load starts at once", () => {
    const { rerender } = render(ui());
    const status = screen.getByRole("status");
    rerender(ui({ isLoading: true }));
    // The end is still in view, so the next page is asked for in one go.
    rerender(ui({ rowCount: 60, isLoading: true }));
    expect(status).toHaveTextContent("30 more items loaded");
    const first = status.firstElementChild;

    rerender(ui({ rowCount: 90 }));
    expect(status).toHaveTextContent("30 more items loaded");
    // The same words: only a new node is spoken.
    expect(status.firstElementChild).not.toBe(first);
  });

  // Undo brings a row back with a refetch of the loaded pages.
  it("says nothing about rows that no next page brought", () => {
    const { rerender } = render(ui({ rowCount: 29 }));
    rerender(ui({ rowCount: 29, isLoading: true }));

    rerender(ui({ rowCount: 30 }));

    expect(screen.getByRole("status").textContent).toBe("");
  });

  it("gives the focus to the first new row when a scrolled load takes the focused button away", () => {
    const { rerender } = render(ui());
    rerender(ui({ isLoading: true }));
    act(() => screen.getByRole("button").focus());

    rerender(ui({ rowCount: 45, hasMore: false }));

    expect(onFocusRow).toHaveBeenCalledExactlyOnceWith(30);
  });

  // Its rows are on screen already, or were removed elsewhere.
  describe("a page with no new row", () => {
    it("gives the focus to the last row when it takes the focused button away", () => {
      const { rerender } = render(ui());
      act(() => screen.getByRole("button").focus());
      rerender(ui({ isLoading: true }));

      rerender(ui({ hasMore: false }));

      expect(onFocusRow).toHaveBeenCalledExactlyOnceWith(29);
    });

    it("moves no focus when the button did not have it", () => {
      const { rerender } = render(ui());
      rerender(ui({ isLoading: true }));

      rerender(ui({ hasMore: false }));

      expect(onFocusRow).not.toHaveBeenCalled();
    });

    it("leaves the focus on the button when there are more pages", () => {
      const { rerender } = render(ui());
      act(() => screen.getByRole("button").focus());
      rerender(ui({ isLoading: true }));

      rerender(ui());

      expect(onFocusRow).not.toHaveBeenCalled();
      expect(screen.getByRole("button")).toHaveFocus();
    });
  });

  it("leaves the focus on the button when a scrolled load brings more", () => {
    const { rerender } = render(ui());
    act(() => screen.getByRole("button").focus());
    rerender(ui({ isLoading: true }));

    rerender(ui({ rowCount: 60 }));

    expect(onFocusRow).not.toHaveBeenCalled();
    expect(screen.getByRole("button")).toHaveFocus();
  });

  it("announces a page that failed", () => {
    render(ui({ failed: true }));

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Couldn't load more items.",
    );
  });
});
