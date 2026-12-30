"use client";
import { useTranslations } from "next-intl";

import { SortSelect } from "@/app/(app)/_components/SortSelect";
import { useItemListView } from "@/app/(app)/items/[type]/_components/hooks/use-item-list-view";
import { TagFilter } from "@/app/(app)/items/[type]/_components/TagFilter";
import { ITEM_LIST_SORTS } from "@/features/items/domain/list/list-params";

interface ItemListFiltersProps {
  tags: string[];
}

// The controls show the choice at once (ItemListViewProvider), and data-pending
// dims the list until the server has answered.
export function ItemListFilters({ tags }: ItemListFiltersProps) {
  const t = useTranslations("pages.items");
  const { shown, isPending, change } = useItemListView();

  return (
    <div
      data-pending={isPending ? "" : undefined}
      className="flex flex-wrap items-center gap-2"
    >
      <SortSelect
        sorts={ITEM_LIST_SORTS}
        value={shown.sort}
        onChange={(sort) => change({ sort })}
        ariaLabel={t("sort")}
      />
      {(tags.length > 0 || shown.tag !== null) && (
        <TagFilter
          tags={tags}
          value={shown.tag}
          onChange={(tag) => change({ tag })}
        />
      )}
    </div>
  );
}
