"use client";

import { useItemListView } from "@/app/(app)/items/[type]/_components/hooks/use-item-list-view";
import { PaginationNav } from "@/components/common/lists/PaginationNav";
import { itemListHref } from "@/features/items/domain/list/list-params";

interface ItemListPaginationProps {
  page: number;
  totalPages: number;
}

// The page and the count are the server's; the sort and the tag of the links
// are the chosen ones, also while the server has not answered yet.
export function ItemListPagination({
  page,
  totalPages,
}: ItemListPaginationProps) {
  const { basePath, shown } = useItemListView();
  return (
    <PaginationNav
      basePath={basePath}
      page={page}
      totalPages={totalPages}
      hrefFor={(target) => itemListHref(basePath, shown, { page: target })}
    />
  );
}
