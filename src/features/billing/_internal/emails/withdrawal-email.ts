import { linesEmail } from "@/features/billing/_internal/emails/lines-email";
import type { Locale } from "@/i18n/config";
import { emailFormatter, emailTranslator } from "@/i18n/email-translator";
import type { BuiltEmail } from "@/lib/html";
import { OPERATOR } from "@/lib/legal/operator";

/** What a withdrawal said (§ 356a (2) BGB) and what it met. */
export interface WithdrawalRecord {
  locale: Locale;
  /** Null when the name given is not the account's (`nameForHolder`). */
  name: string | null;
  declaredAt: Date;
  /**
   * "stopped": it was set to end, by this declaration or before it.
   * "unchanged": it runs on until the operator has asked the holder.
   */
  renewal: "stopped" | "unchanged" | "none";
}

// The acknowledgement of a withdrawal (§ 356a (4) BGB): its content, and the
// date and time of its receipt in Berlin time. It promises nothing about the
// period: the operator checks whether the withdrawal is in time (ADR 0042).
export function buildWithdrawalEmail(record: WithdrawalRecord): BuiltEmail {
  const t = emailTranslator(record.locale);
  const date = emailFormatter(record.locale).dateTime(record.declaredAt, {
    dateStyle: "long",
    timeStyle: "short",
  });
  return linesEmail(t("withdrawal.subject"), t("withdrawal.heading"), [
    t("withdrawal.received", { date }),
    t("withdrawal.contract"),
    record.name
      ? t("withdrawal.name", { name: record.name })
      : t("withdrawal.nameOnRecord"),
    ...(record.renewal === "stopped" ? [t("withdrawal.noRenewal")] : []),
    ...(record.renewal === "unchanged" ? [t("withdrawal.unchanged")] : []),
    t("withdrawal.next"),
    t("withdrawal.notYou", { email: OPERATOR.email }),
    ...(record.renewal === "stopped" ? [t("withdrawal.resume")] : []),
  ]);
}
