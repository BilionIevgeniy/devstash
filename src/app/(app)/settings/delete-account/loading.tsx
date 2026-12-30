"use client";

import { LoadingTitle } from "@/app/(app)/_components/LoadingTitle";
import { useTranslations } from "next-intl";

import { DeletionNoticeSkeleton } from "@/app/(app)/settings/delete-account/_components/DeletionNoticeSkeleton";

// The state a working link opens: its title, its text and its button.
export default function DeleteAccountLoading() {
  const t = useTranslations("account");
  return (
    <>
      <LoadingTitle message="account.confirmTitle" />
      <DeletionNoticeSkeleton
        title={t("confirmTitle")}
        description={t("dialogDescription")}
        button={t("confirmButton")}
      />
    </>
  );
}
