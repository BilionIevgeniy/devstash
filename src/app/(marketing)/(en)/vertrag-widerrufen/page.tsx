import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { MAIN_CONTENT_ID } from "@/components/common/main-content";
import { getSignedInUserId } from "@/features/auth/nextauth/session";
import { getUserProfile } from "@/features/auth/queries";
import { WithdrawContractForm } from "@/features/billing/components/WithdrawContractForm";
import { WithdrawContractFormSkeleton } from "@/features/billing/components/WithdrawContractFormSkeleton";

export const metadata: Metadata = {
  title: "Vertrag widerrufen / Withdraw from the contract - DevStash",
  description:
    "Widerruf nach § 356a BGB. Withdraw from your DevStash Pro contract.",
  alternates: { canonical: "/vertrag-widerrufen" },
};

// Its Server Actions take this too, with the work after their answer: shorter
// than the lease of a declaration (DECLARATION_LEASE_MS, ADR 0040).
export const maxDuration = 60;

// The withdrawal function (§ 356a BGB, ADR 0042), built like the cancellation
// page beside it: the session is read under Suspense, so the title and the lead
// are the static shell.
export default async function WithdrawContractPage() {
  const t = await getTranslations({
    locale: "en",
    namespace: "billing.withdraw",
  });

  return (
    <main
      id={MAIN_CONTENT_ID}
      tabIndex={-1}
      className="marketing-container pt-28 pb-20 outline-none"
    >
      <div className="mx-auto max-w-xl space-y-6">
        <h1 className="text-3xl font-bold tracking-tight">{t("title")}</h1>
        <p className="text-muted-foreground">{t("lead")}</p>
        <Suspense fallback={<WithdrawContractFormSkeleton />}>
          <WithdrawContract />
        </Suspense>
      </div>
    </main>
  );
}

async function WithdrawContract() {
  const userId = await getSignedInUserId();
  const profile = userId ? await getUserProfile(userId) : null;
  return (
    <WithdrawContractForm
      account={profile && { name: profile.name ?? "", email: profile.email }}
    />
  );
}
