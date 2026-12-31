import type { ReactNode } from "react";

import { useListDate } from "@/components/common/hooks/use-list-date";

import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

// Shared with the loading.tsx files, so the skeleton rows are as tall as the
// real ones.
export const LIST_ROW_HEIGHT = "h-9 max-md:h-11";
// The date's column, from md up as wide as a date with its year ("31. Dez.
// 2025"), so the rows line up and the skeleton's bar stands where the date
// will. On a phone the width goes to the title: a date with a year grows it.
const DATE_COLUMN = "md:w-24";
export const LIST_ROW_DATE = `min-w-14 ${DATE_COLUMN}`;
export const LIST_ROW_DATE_BAR = `w-14 ${DATE_COLUMN}`;
// For what wraps a row, the drawer trigger or a link, so both act the same. The
// ring is inset: the rows touch, and a neighbour would paint over an outer one.
export const LIST_ROW_WRAPPER =
  "block min-w-0 flex-1 rounded-none focus-visible:outline-hidden forced-colors:focus-visible:-outline-offset-2 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring";

interface ListRowProps {
  icon: ReactNode;
  title: string;
  badge?: string;
  date: Date;
}

export function ListRow({ icon, title, badge, date }: ListRowProps) {
  const listDate = useListDate();
  return (
    <div
      className={cn(
        "flex items-center gap-3 px-2 font-mono text-sm",
        LIST_ROW_HEIGHT,
      )}
    >
      {icon}
      <span className="min-w-0 flex-1 truncate">{title}</span>
      {badge && (
        <Badge
          variant="secondary"
          className="hidden font-normal sm:inline-flex"
        >
          {badge}
        </Badge>
      )}
      <time
        dateTime={date.toISOString()}
        // "Now" may be another year in the browser than it was on the server.
        suppressHydrationWarning
        className={cn(
          "shrink-0 text-right text-xs whitespace-nowrap text-muted-foreground",
          LIST_ROW_DATE,
        )}
      >
        {listDate(date)}
      </time>
    </div>
  );
}
