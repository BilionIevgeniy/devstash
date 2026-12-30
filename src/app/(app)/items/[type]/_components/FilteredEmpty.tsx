"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";

import { useItemListView } from "@/app/(app)/items/[type]/_components/hooks/use-item-list-view";
import { buttonVariants } from "@/components/ui/button";
import { itemListHref } from "@/features/items/domain/list/list-params";

// A filter that matches nothing, for example a shared link with a tag the
// viewer does not have. Clearing drops the tag and keeps the sort. A plain
// click is a change like the filters' own, so a sort chosen right after it does
// not bring the tag back; the href is for a new tab.
export function FilteredEmpty() {
  const t = useTranslations("pages.items");
  const { basePath, shown, change } = useItemListView();
  return (
    <div className="flex flex-col items-start gap-3">
      <p className="text-sm text-muted-foreground">{t("filteredEmpty")}</p>
      <Link
        href={itemListHref(basePath, shown, { tag: null })}
        onNavigate={(event) => {
          event.preventDefault();
          change({ tag: null });
        }}
        className={buttonVariants({ variant: "outline", size: "sm" })}
      >
        {t("clearFilters")}
      </Link>
    </div>
  );
}
