import "server-only";

import { toItemTypeInfo } from "@/features/item-types/domain/item-type";
import { itemTypeSelect } from "@/features/item-types/queries";
import { copyValueOf } from "@/features/items/domain/item-fields";
import type { DashboardItem, ItemCardData } from "@/features/items/types";
import type { Prisma } from "@/generated/prisma/client";
import { compareNames } from "@/lib/utils";

// The orders, selects and mappers the queries of items share: shapes, no reads
// (ADR 0017).

// The id settles equal dates, so a row cannot move between pages.
export const NEWEST_FIRST = [
  { createdAt: "desc" },
  { id: "desc" },
] satisfies Prisma.ItemOrderByWithRelationInput[];

// The order of the listings: type pages and collections.
export const PINNED_FIRST = [
  { isPinned: "desc" },
  ...NEWEST_FIRST,
] satisfies Prisma.ItemOrderByWithRelationInput[];

// An item's tags, each with its AI mark (ADR 0027). Not ordered here: the
// database's collation on Neon is C.UTF-8, which puts "Zebra" before "apple"
// and "Äpfel" last. toTagFields orders the names; the id only settles names
// that are equal up to case and accents.
export const itemTagsSelect = {
  select: { aiGenerated: true, tag: { select: { name: true } } },
  orderBy: { tagId: "asc" },
} satisfies Prisma.Item$tagsArgs;

interface RawTagLink {
  aiGenerated: boolean;
  tag: { name: string };
}

// The one place the tag links become the names and the AI-marked names, in the
// order a person reads them.
export function toTagFields(links: RawTagLink[]): {
  tags: string[];
  aiTags: string[];
} {
  const byName = links.toSorted((a, b) => compareNames(a.tag.name, b.tag.name));
  return {
    tags: byName.map(({ tag }) => tag.name),
    aiTags: byName
      .filter((link) => link.aiGenerated)
      .map(({ tag }) => tag.name),
  };
}

export const dashboardItemSelect = {
  id: true,
  title: true,
  description: true,
  descriptionAiGenerated: true,
  isFavorite: true,
  isPinned: true,
  createdAt: true,
  type: { select: itemTypeSelect },
  tags: itemTagsSelect,
} satisfies Prisma.ItemSelect;

type RawItem = Prisma.ItemGetPayload<{ select: typeof dashboardItemSelect }>;

export function toDashboardItem({
  type,
  tags,
  ...item
}: RawItem): DashboardItem {
  return {
    ...item,
    type: toItemTypeInfo(type),
    ...toTagFields(tags),
  };
}

export const cardItemSelect = {
  ...dashboardItemSelect,
  contentType: true,
  content: true,
  url: true,
} satisfies Prisma.ItemSelect;

type RawCardItem = Prisma.ItemGetPayload<{ select: typeof cardItemSelect }>;

// The content is read only to tell whether there is something to copy; it
// stays on the server, and the copy button fetches it on click.
export function toItemCardData({
  contentType,
  content,
  url,
  ...item
}: RawCardItem): ItemCardData {
  return {
    ...toDashboardItem(item),
    canCopy: copyValueOf({ contentType, content, url }) !== null,
  };
}
