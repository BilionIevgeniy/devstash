import Link from "next/link";
import { useTranslations } from "next-intl";

import { CollectionCardActions } from "@/features/collections/_internal/components/CollectionCardActions";
import { collectionAccent } from "@/features/collections/domain/collection-accent";
import { TypeIcon } from "@/features/item-types/components/TypeIcon";
import { typeLabel } from "@/features/item-types/domain/item-type";
import type { DashboardCollection } from "@/features/collections/types";

interface CollectionCardProps {
  collection: DashboardCollection;
  /** The level below the heading the cards stand under. */
  headingLevel?: "h2" | "h3";
}

// The link stretches over the whole card through its ::after, and the actions
// sit above it: a button may not be inside a link, and a click on it must not
// navigate.
export function CollectionCard({
  collection,
  headingLevel: Heading = "h3",
}: CollectionCardProps) {
  const { types } = collection;
  const accentColor = collectionAccent(types);
  const t = useTranslations("common");
  const typeName = useTranslations("itemTypes");

  return (
    <div
      className="relative rounded-lg border border-l-4 bg-card p-4 transition-colors hover:bg-accent"
      style={accentColor ? { borderLeftColor: accentColor } : undefined}
    >
      <div className="pr-16">
        <Heading className="truncate font-medium">
          <Link
            href={`/collections/${collection.id}`}
            className="outline-none after:absolute focus-visible:after:outline-hidden after:-inset-px after:-left-1 after:rounded-lg focus-visible:after:ring-2 focus-visible:after:ring-ring"
          >
            {collection.name}
          </Link>
        </Heading>
      </div>
      <p className="text-sm text-muted-foreground">
        {t("itemCount", { count: collection.itemCount })}
      </p>
      <p className="mt-3 min-h-5 truncate text-sm text-muted-foreground">
        {collection.description}
      </p>
      <div className="mt-3 flex h-4 items-center gap-2">
        {types.map((type) => (
          <TypeIcon
            key={type.id}
            name={type.icon}
            className="size-4"
            typeColor={type.color}
            aria-label={typeLabel(typeName, type.name, "one")}
          />
        ))}
      </div>
      <CollectionCardActions collection={collection} />
    </div>
  );
}
