"use client";

import { useTranslations } from "next-intl";

import { bilingualDate } from "@/features/billing/_internal/components/cancel/bilingual-date";
import { DeclarationReceipt } from "@/features/billing/_internal/components/cancel/DeclarationReceipt";
import type { CancellationValues } from "@/features/billing/_internal/components/hooks/use-cancellation";

interface DeclarationRecordProps {
  values: CancellationValues;
  declaredAt: string;
  signedIn: boolean;
}

// The record of a cancellation (§ 312k (3) BGB).
export function DeclarationRecord({
  values,
  declaredAt,
  signedIn,
}: DeclarationRecordProps) {
  const t = useTranslations("billing.cancel");
  const lines = [
    t("doneAt", bilingualDate(new Date(declaredAt), "longWithTime")),
    t("contract"),
    t("doneKind", { kind: values.kind }),
    ...(signedIn
      ? []
      : [
          t("doneName", { name: values.name }),
          t("doneEmail", { email: values.email }),
        ]),
    ...(values.kind === "extraordinary" && values.reason
      ? [t("doneReason", { reason: values.reason })]
      : []),
  ];

  return (
    <DeclarationReceipt
      title={t("doneTitle")}
      lines={lines}
      note={t(signedIn ? "doneNoteOwn" : "doneNote")}
    />
  );
}
