"use client";

import { useRouter } from "next/navigation";
import { useOptimistic, useTransition, type ReactNode } from "react";

import { ItemListViewContext } from "@/app/(app)/items/[type]/_components/hooks/use-item-list-view";
import {
  itemListHref,
  type ItemListParams,
} from "@/features/items/domain/list/list-params";

interface ItemListViewProviderProps {
  basePath: string;
  /** The view the server rendered. */
  params: ItemListParams;
  children: ReactNode;
}

// The server sorts and filters, so a change is a navigation. It runs in a
// transition: the current list stays on screen, dimmed through data-pending
// (`group-has-data-pending/list:` on the page), until the new one commits.
// useOptimistic holds the choice meanwhile, for the filters, the page links and
// "Clear filters" alike, so two quick steps both land. replace, so Back leaves
// the page instead of stepping through every choice.
export function ItemListViewProvider({
  basePath,
  params,
  children,
}: ItemListViewProviderProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [shown, setShown] = useOptimistic(params);

  function change(next: Partial<ItemListParams>) {
    startTransition(() => {
      setShown({ ...shown, ...next });
      router.replace(itemListHref(basePath, shown, next), { scroll: false });
    });
  }

  return (
    <ItemListViewContext value={{ basePath, shown, isPending, change }}>
      {children}
    </ItemListViewContext>
  );
}
