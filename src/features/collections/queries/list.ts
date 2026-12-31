import "server-only";

import { cache } from "react";

import { fetchCollections } from "@/features/collections/_internal/queries/collection-rows";
import type {
  CollectionOption,
  CollectionSummary,
  DashboardCollection,
} from "@/features/collections/types";
import { CARDS_PER_PAGE, type Paginated, readPage } from "@/lib/pagination";
import { prisma } from "@/lib/postgres/prisma";
import { compareNames } from "@/lib/utils";

export function getUserCollections(
  userId: string,
  page: number,
): Promise<Paginated<DashboardCollection>> {
  return readPage(
    page,
    CARDS_PER_PAGE,
    () => prisma.collection.count({ where: { userId } }),
    (skip, take) => fetchCollections(userId, {}, { skip, take }),
  );
}

// cache() shares the read between the page and its title.
export const getCollectionById = cache(function getCollectionById(
  userId: string,
  id: string,
): Promise<CollectionSummary | null> {
  return prisma.collection.findFirst({
    where: { id, userId },
    select: { id: true, name: true, description: true, isFavorite: true },
  });
});

// By name here and not in the database, whose collation on Neon (C.UTF-8) puts
// "Zebra" before "apple"; the id settles equal names.
export async function getCollectionOptions(
  userId: string,
): Promise<CollectionOption[]> {
  const options = await prisma.collection.findMany({
    where: { userId },
    orderBy: { id: "asc" },
    select: { id: true, name: true },
  });
  return options.toSorted((a, b) => compareNames(a.name, b.name));
}
