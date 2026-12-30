import { Activity } from "react";
import { describe, expect, it, vi } from "vitest";

import { act, render, renderHook, waitFor } from "../../../../../test/intl";
import { createQueryClient } from "@/components/common/providers/query-client";
import type { FavoriteItem, FirstListPage } from "@/features/items/types";
import { fail } from "@/lib/errors/action-result";
import { RouteError } from "@/lib/errors/route-error";

const { fetchFavoritePage, router } = vi.hoisted(() => ({
  fetchFavoritePage: vi.fn(),
  router: { bfcacheId: "bf-1" },
}));
vi.mock("sonner", () => ({ toast: { error: vi.fn(), dismiss: vi.fn() } }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock(
  "@/features/items/_internal/components/fetch/fetch-item-list-page",
  () => ({
    fetchFavoritePage,
    fetchPinnedPage: vi.fn(),
  }),
);

import { toast } from "sonner";

import { useFavoritePages } from "@/features/items/components/hooks/use-item-list-pages";

function favorite(id: string): FavoriteItem {
  return {
    id,
    title: id,
    description: null,
    isFavorite: true,
    isPinned: false,
    descriptionAiGenerated: false,
    aiTags: [],
    createdAt: new Date("2026-01-01T00:00:00Z"),
    favoritedAt: new Date("2026-03-01T00:00:00Z"),
    tags: [],
    type: { id: "t", name: "snippet", slug: "snippets", icon: "Code" },
  };
}

function first(ids: string[]): FirstListPage<FavoriteItem> {
  return {
    sort: "newest",
    page: { rows: ids.map(favorite), nextCursor: "c1" },
    renderedAt: Date.now(),
  };
}

const ids = (rows: FavoriteItem[]) => rows.map((row) => row.id);

describe("useFavoritePages", () => {
  // The bfcacheId in the key (ADR 0025): Back finds every page loaded before,
  // a fresh navigation starts from the server's page.
  it("keeps the loaded pages for the same segment and starts over for a fresh one", async () => {
    fetchFavoritePage.mockResolvedValue({
      rows: [favorite("b")],
      nextCursor: null,
    });
    const queryClient = createQueryClient();
    const { result, unmount } = renderHook(
      () => useFavoritePages("newest", first(["a"])),
      { queryClient },
    );
    act(() => result.current.loadMore());
    await waitFor(() => expect(ids(result.current.rows)).toEqual(["a", "b"]));
    unmount();

    const back = renderHook(() => useFavoritePages("newest", first(["a"])), {
      queryClient,
    });
    expect(ids(back.result.current.rows)).toEqual(["a", "b"]);
    back.unmount();

    router.bfcacheId = "bf-2";
    const fresh = renderHook(() => useFavoritePages("newest", first(["z"])), {
      queryClient,
    });
    expect(ids(fresh.result.current.rows)).toEqual(["z"]);
    router.bfcacheId = "bf-1";
  });

  // A row renamed or starred again elsewhere moves past the cursor and comes
  // with a later page once more (ADR 0025).
  it("shows a row once when a later page repeats it, and goes on from the server's cursor", async () => {
    fetchFavoritePage
      .mockResolvedValueOnce({
        rows: [favorite("c"), favorite("a")],
        nextCursor: "c2",
      })
      .mockResolvedValueOnce({ rows: [favorite("d")], nextCursor: null });
    const { result } = renderHook(() =>
      useFavoritePages("newest", first(["a", "b"])),
    );

    act(() => result.current.loadMore());
    await waitFor(() =>
      expect(ids(result.current.rows)).toEqual(["a", "b", "c"]),
    );
    act(() => result.current.loadMore());

    await waitFor(() =>
      expect(ids(result.current.rows)).toEqual(["a", "b", "c", "d"]),
    );
    expect(fetchFavoritePage).toHaveBeenLastCalledWith(
      "newest",
      "c2",
      expect.any(AbortSignal),
    );
  });

  // A next page asked for during a refetch would join it and fetch nothing,
  // so the button shows that the list is busy.
  it("is busy while the loaded pages are refetched", async () => {
    const refetch = Promise.withResolvers<{
      rows: FavoriteItem[];
      nextCursor: string | null;
    }>();
    fetchFavoritePage.mockReturnValue(refetch.promise);
    const queryClient = createQueryClient();
    const { result } = renderHook(
      () => useFavoritePages("newest", first(["a"])),
      { queryClient },
    );
    expect(result.current.isLoadingMore).toBe(false);

    act(() => {
      void queryClient.invalidateQueries({ queryKey: ["items", "lists"] });
    });

    await waitFor(() => expect(result.current.isLoadingMore).toBe(true));
    await act(async () =>
      refetch.resolve({ rows: [favorite("a")], nextCursor: null }),
    );
    await waitFor(() => expect(result.current.isLoadingMore).toBe(false));
  });

  // Undo waits for a refetch to bring its row back; without a word the row
  // would just be missing.
  it("says so when the loaded pages could not be read again, each time, and offers to try again", async () => {
    fetchFavoritePage.mockRejectedValue(
      new RouteError(401, fail("unauthorized")),
    );
    const queryClient = createQueryClient();
    const { result } = renderHook(
      () => useFavoritePages("newest", first(["a"])),
      { queryClient },
    );

    await act(() => queryClient.invalidateQueries({ queryKey: ["items"] }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledOnce());
    expect(toast.error).toHaveBeenCalledWith(
      "Couldn't refresh the list. It may be out of date.",
      expect.objectContaining({
        action: expect.objectContaining({ label: "Try again" }),
      }),
    );
    expect(ids(result.current.rows)).toEqual(["a"]);

    const action = vi.mocked(toast.error).mock.calls[0][1]
      ?.action as unknown as { onClick: (event: Event) => void };
    // The toast stays until the answer: sonner would drop a second failure
    // together with a toast it is closing.
    const click = new Event("click", { cancelable: true });
    act(() => action.onClick(click));
    expect(click.defaultPrevented).toBe(true);
    await waitFor(() => expect(toast.error).toHaveBeenCalledTimes(2));
    expect(toast.dismiss).not.toHaveBeenCalled();

    fetchFavoritePage.mockResolvedValue({
      rows: [favorite("a")],
      nextCursor: null,
    });
    act(() => action.onClick(new Event("click")));
    await waitFor(() => expect(toast.dismiss).toHaveBeenCalledOnce());
    expect(toast.error).toHaveBeenCalledTimes(2);
  });

  // Query keeps the old error while it asks again.
  it("leaves a failed next page to the end of the list, also while the pages are read again after it", async () => {
    fetchFavoritePage.mockRejectedValue(
      new RouteError(401, fail("unauthorized")),
    );
    const queryClient = createQueryClient();
    const { result } = renderHook(
      () => useFavoritePages("newest", first(["a"])),
      { queryClient },
    );

    act(() => result.current.loadMore());

    await waitFor(() => expect(result.current.loadMoreFailed).toBe(true));
    const refetch = Promise.withResolvers<{
      rows: FavoriteItem[];
      nextCursor: string | null;
    }>();
    fetchFavoritePage.mockReturnValue(refetch.promise);
    act(() => {
      void queryClient.refetchQueries({ queryKey: ["items"] });
    });
    await waitFor(() => expect(result.current.isLoadingMore).toBe(true));
    await act(async () =>
      refetch.resolve({ rows: [favorite("a")], nextCursor: null }),
    );
    await waitFor(() => expect(result.current.isLoadingMore).toBe(false));

    expect(toast.error).not.toHaveBeenCalled();
  });

  // A hidden route keeps its state and runs its effects again on return.
  it("does not repeat an old failure when its route comes back", async () => {
    fetchFavoritePage.mockRejectedValue(
      new RouteError(401, fail("unauthorized")),
    );
    const queryClient = createQueryClient();
    let mode: "visible" | "hidden" = "visible";
    function List() {
      useFavoritePages("newest", first(["a"]));
      return null;
    }
    const ui = () => (
      <Activity mode={mode}>
        <List />
      </Activity>
    );
    const { rerender } = render(ui(), { queryClient });
    await act(() => queryClient.invalidateQueries({ queryKey: ["items"] }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledOnce());
    fetchFavoritePage.mockReturnValue(new Promise(() => {}));

    mode = "hidden";
    rerender(ui());
    mode = "visible";
    rerender(ui());
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
    });

    expect(toast.error).toHaveBeenCalledOnce();
  });
});
