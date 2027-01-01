"use client";

import { useFormatter, useTranslations } from "next-intl";

import { SkeletonText } from "@/components/common/skeletons/SkeletonText";
import {
  PROFILE_INFO,
  USAGE_TOTALS,
  USAGE_TYPES,
} from "@/app/(app)/profile/_components/profile-classes";
import { Skeleton } from "@/components/ui/skeleton";

const TOTALS = 2;
// The built-in types; a user with custom types has more.
const TYPE_ROWS = 7;
// Client components, so a fallback reads no request (PageHeader).
// Any date does: with the month cut ("medium") the line breaks at the same
// widths for a short date and a long one. Written out, "September 28" took a
// second line on a phone and "May 1" did not, so the page moved by a line.
const TYPICAL_DATE = new Date("2025-11-30T12:00:00Z");

export function ProfileInfoSkeleton() {
  const format = useFormatter();
  const t = useTranslations("pages.profile");
  return (
    <div className={PROFILE_INFO}>
      <Skeleton className="size-16 shrink-0 rounded-full" />
      <div className="min-w-0">
        <div className="flex h-7 items-center">
          <Skeleton className="h-5 w-32" />
        </div>
        <div className="flex h-5 items-center">
          <Skeleton className="h-4 w-44 max-w-full" />
        </div>
        <SkeletonText className="mt-1 text-sm">
          {t("memberSince", { date: format.dateTime(TYPICAL_DATE, "medium") })}
        </SkeletonText>
      </div>
    </div>
  );
}

export function UsageStatsSkeleton() {
  return (
    <section className="space-y-4">
      <Skeleton className="h-7 w-32" />
      <div className={USAGE_TOTALS}>
        {Array.from({ length: TOTALS }, (_, index) => (
          <Skeleton key={index} className="h-22.5 rounded-lg" />
        ))}
      </div>
      <div className={USAGE_TYPES}>
        {Array.from({ length: TYPE_ROWS }, (_, index) => (
          <Skeleton key={index} className="h-12.5 rounded-lg" />
        ))}
      </div>
    </section>
  );
}
