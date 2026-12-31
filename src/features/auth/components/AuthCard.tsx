import type { ReactNode } from "react";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";

import { Logo } from "@/components/common/Logo";
import { homePath } from "@/i18n/config";
import {
  CANCEL_CONTRACTS_PATH,
  IMPRINT_PATH,
  PRIVACY_PATH,
  WITHDRAW_CONTRACT_PATH,
} from "@/lib/http/legal-paths";

const LEGAL_LINK =
  "inline-flex min-h-11 min-w-11 items-center justify-center underline underline-offset-4 transition-colors hover:text-foreground";

interface AuthCardProps {
  title: string;
  description: string;
  children: ReactNode;
}

export function AuthCard({ title, description, children }: AuthCardProps) {
  const t = useTranslations("auth.card");

  return (
    <main className="flex flex-1 items-center justify-center p-4">
      <div className="w-full max-w-sm">
        {/* The homepage in the page's language, as the logo below. */}
        <Link
          href={homePath(useLocale())}
          className="inline-flex min-h-11 items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="size-4" />
          {t("backHome")}
        </Link>
        <div className="space-y-6 rounded-xl border bg-card p-6 text-card-foreground">
          <div className="space-y-2 text-center">
            <div className="flex justify-center">
              <Logo />
            </div>
            <h1 className="text-xl font-semibold">{title}</h1>
            <p className="text-sm text-muted-foreground">{description}</p>
          </div>
          {children}
        </div>
        <nav
          aria-label={t("legal")}
          className="flex flex-wrap justify-center gap-x-6 text-xs text-muted-foreground"
        >
          <Link href={PRIVACY_PATH} className={LEGAL_LINK}>
            {t("privacy")}
          </Link>
          <Link href={IMPRINT_PATH} className={LEGAL_LINK}>
            {t("imprint")}
          </Link>
          <Link
            href={CANCEL_CONTRACTS_PATH}
            prefetch={false}
            className={LEGAL_LINK}
            lang="de"
          >
            {t("cancelContracts")}
          </Link>
          <Link
            href={WITHDRAW_CONTRACT_PATH}
            prefetch={false}
            className={LEGAL_LINK}
            lang="de"
          >
            {t("withdrawContract")}
          </Link>
        </nav>
      </div>
    </main>
  );
}
