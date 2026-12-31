"use client";

import { useTranslations } from "next-intl";

import { SkeletonButton } from "@/components/common/skeletons/SkeletonButton";
import { SkeletonText } from "@/components/common/skeletons/SkeletonText";
import { Skeleton } from "@/components/ui/skeleton";

const FIELDS = ["name", "email"] as const;

// What the § 356a page shows while it reads the session: the signed-out form at
// its heights. A client component for the reason of CancelContractFormSkeleton.
export function WithdrawContractFormSkeleton() {
  const t = useTranslations("billing.withdraw");
  return (
    <div className="space-y-4" aria-hidden="true">
      <SkeletonText>{t("contract")}</SkeletonText>
      {FIELDS.map((field) => (
        <div key={field} className="space-y-2">
          <SkeletonText className="text-sm font-medium">
            {t(field)}
          </SkeletonText>
          <Skeleton className="h-8 w-full max-md:h-11" />
        </div>
      ))}
      <SkeletonButton>{t("submit")}</SkeletonButton>
    </div>
  );
}
