import { render, screen, waitFor } from "../../../../../test/intl";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";

import type { DashboardItem, ItemDetailJson } from "@/features/items/types";

const { deleteItem, toastError, toastSuccess, navigation } = vi.hoisted(() => ({
  deleteItem: vi.fn(),
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
  navigation: { replace: vi.fn(), refresh: vi.fn() },
}));
vi.mock("@/features/items/actions/item", () => ({ deleteItem }));
vi.mock("sonner", () => ({
  toast: { error: toastError, success: toastSuccess },
}));
vi.mock("next/navigation", () => ({
  useRouter: () => navigation,
  useParams: () => ({}),
  unstable_isUnrecognizedActionError: () => false,
  unstable_rethrow: vi.fn(),
}));
// The view has its own tests; this probe is the page's Delete.
vi.mock("@/features/items/_internal/components/drawer/ItemDetailView", () => ({
  ItemDetailView: ({
    item,
    onDelete,
  }: {
    item: DashboardItem;
    onDelete: (id: string) => Promise<boolean>;
  }) => (
    <button type="button" onClick={() => void onDelete(item.id)}>
      Delete
    </button>
  ),
}));

import { ItemDetailPage } from "@/features/items/components/drawer/ItemDetailPage";

const ITEM = { id: "item-1", title: "Debounce" } as DashboardItem;
const DETAIL = { id: "item-1" } as ItemDetailJson;

// The list replaces the page when the router navigates, as the route does.
function Route() {
  const [isList, setIsList] = useState(false);
  navigation.replace.mockImplementation(() => setIsList(true));
  return isList ? (
    <p>Notes list</p>
  ) : (
    <ItemDetailPage
      item={ITEM}
      detail={DETAIL}
      canUseAi={false}
      editMode="full"
      listHref="/items/notes"
    />
  );
}

describe("ItemDetailPage delete", () => {
  it("shows its toast only once the list has replaced the page", async () => {
    const pageOnScreen: boolean[] = [];
    toastSuccess.mockImplementation(() =>
      pageOnScreen.push(
        screen.queryByRole("button", { name: "Delete" }) !== null,
      ),
    );
    deleteItem.mockResolvedValue({ success: true, data: null, error: null });
    const user = userEvent.setup();
    render(<Route />);

    await user.click(screen.getByRole("button", { name: "Delete" }));

    expect(await screen.findByText("Notes list")).toBeInTheDocument();
    expect(navigation.replace).toHaveBeenCalledWith("/items/notes");
    await waitFor(() => expect(pageOnScreen).toEqual([false]));
  });
});
