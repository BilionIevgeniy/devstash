import { FilteredEmpty } from "@/app/(app)/items/[type]/_components/FilteredEmpty";
import {
  isSystemTypeName,
  typeLabel,
} from "@/features/item-types/domain/item-type";
import { getTranslations } from "next-intl/server";
import type { ItemTypeInfo } from "@/features/item-types/types";
import { FileList } from "@/features/items/components/lists/FileList";
import { ImageGallery } from "@/features/items/components/lists/ImageGallery";
import { ItemList } from "@/features/items/components/lists/ItemList";
import { typeListing } from "@/features/items/domain/item-fields";
import {
  isFilteredList,
  type ItemListParams,
} from "@/features/items/domain/list/list-params";
import { getItemsOfType } from "@/features/items/queries/type-page";
import { getUserFileListItems } from "@/features/items/services/file-list";
import { getUserGalleryItems } from "@/features/items/services/gallery";
import { CARDS_PER_PAGE, pageSkip } from "@/lib/pagination";

interface ItemsListingProps {
  userId: string;
  type: ItemTypeInfo;
  params: ItemListParams;
  totalCount: number;
}

// The rows of one page, in the Suspense of the page. The page is already
// clamped by the count the page read, and the empty state follows that count,
// so the header and the list cannot disagree. An image type shows its items as
// thumbnails, a file type as rows of files, every other type as cards.
export async function ItemsListing({
  userId,
  type,
  params,
  totalCount,
}: ItemsListingProps) {
  const t = await getTranslations("pages.items");
  if (totalCount === 0 && isFilteredList(params)) {
    return <FilteredEmpty />;
  }

  const typeName = await getTranslations("itemTypes");
  // The user's own name of a type has no plural we could know ("Noch keine
  // Rezept."), so its sentence leaves the name as it is.
  const emptyMessage = isSystemTypeName(type.name)
    ? t("empty", { type: typeLabel(typeName, type.name, "other") })
    : t("emptyCustom", { type: type.name });
  const read = [
    userId,
    type.id,
    params,
    pageSkip(params.page, CARDS_PER_PAGE),
    CARDS_PER_PAGE,
  ] as const;

  switch (typeListing(type.name)) {
    case "gallery": {
      const items = totalCount === 0 ? [] : await getUserGalleryItems(...read);
      return <ImageGallery items={items} emptyMessage={emptyMessage} />;
    }
    case "files": {
      const items = totalCount === 0 ? [] : await getUserFileListItems(...read);
      return <FileList items={items} emptyMessage={emptyMessage} />;
    }
    case "cards": {
      const items = totalCount === 0 ? [] : await getItemsOfType(...read);
      return <ItemList items={items} emptyMessage={emptyMessage} />;
    }
  }
}
