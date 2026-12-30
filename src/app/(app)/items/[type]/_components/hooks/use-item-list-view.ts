import { createContext, useContext } from "react";

import type { ItemListParams } from "@/features/items/domain/list/list-params";

export interface ItemListView {
  basePath: string;
  /** What the user has chosen, also before the server has answered. */
  shown: ItemListParams;
  isPending: boolean;
  change: (next: Partial<ItemListParams>) => void;
}

export const ItemListViewContext = createContext<ItemListView | null>(null);

// Everything on a type page that writes the list's URL starts from `shown`,
// never from the params the server rendered: a navigation drops the one still
// running, and with it a sort or a tag that only the running one carries.
export function useItemListView(): ItemListView {
  const view = useContext(ItemListViewContext);
  if (!view) {
    throw new Error("useItemListView must be used inside ItemListViewProvider");
  }
  return view;
}
