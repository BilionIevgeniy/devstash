import type { CancellationKind } from "@/features/billing/domain/cancellation";
import type { Locale } from "@/i18n/config";
import { emailFormatter, emailTranslator } from "@/i18n/email-translator";
import type { BuiltEmail } from "@/lib/html";
import { linesEmail } from "@/features/billing/_internal/emails/lines-email";

/** What a § 312k declaration said and what it did. */
export interface CancellationRecord {
  locale: Locale;
  kind: CancellationKind;
  reason?: string;
  /** Only of a holder who was signed in, never a stranger's (ADR 0032). */
  name?: string;
  declaredAt: Date;
  /** When the cancelled subscription ends, if known. */
  periodEnd: Date | null;
}

function effectLine(
  record: CancellationRecord,
  t: ReturnType<typeof emailTranslator>,
  date: (d: Date) => string,
) {
  const { periodEnd } = record;
  return periodEnd
    ? t("cancellation.endsOn", { date: date(periodEnd) })
    : t("cancellation.endsAtTerm");
}

// The confirmation of a cancellation (§ 312k (4) BGB): its content, and the
// date and time of the declaration in Berlin time. Sent to the address on
// file, so it also tells the holder how to resume if they did not send it.
export function buildCancellationEmail(record: CancellationRecord): BuiltEmail {
  const t = emailTranslator(record.locale);
  const format = emailFormatter(record.locale);
  const lines = [
    t("cancellation.received", {
      date: format.dateTime(record.declaredAt, {
        dateStyle: "long",
        timeStyle: "short",
      }),
    }),
    t("cancellation.contract"),
    t("cancellation.kind", { kind: record.kind }),
    ...(record.name ? [t("cancellation.name", { name: record.name })] : []),
    ...(record.reason
      ? [t("cancellation.reason", { reason: record.reason })]
      : []),
    effectLine(record, t, (d) => format.dateTime(d, "long")),
    t("cancellation.resume"),
  ];

  return linesEmail(
    t("cancellation.subject"),
    t("cancellation.heading"),
    lines,
  );
}
