import type { ReactNode } from "react";
import { useFormatter } from "next-intl";

// Shared with loading.tsx, so the title does not move when the content commits.
export const FAVORITE_SECTION_HEADER =
  "flex h-8 items-center justify-between gap-3 max-md:h-11";

interface FavoriteSectionProps {
  title: string;
  count: number;
  action: ReactNode;
  children: ReactNode;
}

// The rows sit in a plain div with no spacing or dividers: a row that leaves goes
// whole, and nothing of it may stay behind.
export function FavoriteSection({
  title,
  count,
  action,
  children,
}: FavoriteSectionProps) {
  const format = useFormatter();
  return (
    <section className="space-y-2">
      <div className={FAVORITE_SECTION_HEADER}>
        <h2 className="font-mono text-sm font-semibold">
          {title}{" "}
          <span className="text-muted-foreground">
            ({format.number(count)})
          </span>
        </h2>
        {action}
      </div>
      <div>{children}</div>
    </section>
  );
}
