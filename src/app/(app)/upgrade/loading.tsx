import { LoadingTitle } from "@/app/(app)/_components/LoadingTitle";
import { UpgradeHeader } from "@/features/billing/components/upgrade/UpgradeHeader";
import { UpgradePlansSkeleton } from "@/features/billing/components/upgrade/UpgradePlansSkeleton";
import { isStripeTestMode } from "@/lib/vendors/stripe";

export default function UpgradeLoading() {
  return (
    <div className="space-y-8">
      <LoadingTitle message="billing.upgradePage.title" />
      <UpgradeHeader />
      <UpgradePlansSkeleton testMode={isStripeTestMode()} />
    </div>
  );
}
