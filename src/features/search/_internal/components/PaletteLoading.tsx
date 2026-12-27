import { useTranslations } from "next-intl";

import { Skeleton } from "@/components/ui/skeleton";

const LOADING_ROWS = [0, 1, 2, 3, 4];

export function PaletteLoading() {
  const t = useTranslations("search");
  return (
    <div
      className="space-y-1 p-1"
      role="status"
      aria-label={t("loadingSearch")}
    >
      {LOADING_ROWS.map((row) => (
        <Skeleton key={row} className="h-11 w-full rounded-lg" />
      ))}
    </div>
  );
}
