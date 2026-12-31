"use client";

import { Loader2 } from "lucide-react";
import { useTranslations } from "next-intl";

import { Field } from "@/components/common/Field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { bilingualDate } from "@/features/billing/_internal/components/cancel/bilingual-date";
import { BilingualError } from "@/features/billing/_internal/components/cancel/BilingualError";
import { DeclarationReceipt } from "@/features/billing/_internal/components/cancel/DeclarationReceipt";
import {
  useWithdrawal,
  type WithdrawalState,
  type WithdrawalValues,
} from "@/features/billing/_internal/components/hooks/use-withdrawal";
import { CANCELLATION_NAME_MAX } from "@/features/billing/domain/cancellation";

interface WithdrawContractFormProps {
  /** Null for a visitor who is not signed in. */
  account: WithdrawalValues | null;
}

function WithdrawalReceipt({
  values,
  declaredAt,
  signedIn,
}: {
  values: WithdrawalValues;
  declaredAt: string;
  signedIn: boolean;
}) {
  const t = useTranslations("billing");
  return (
    <DeclarationReceipt
      title={t("withdraw.doneTitle")}
      lines={[
        t("cancel.doneAt", bilingualDate(new Date(declaredAt), "longWithTime")),
        t("withdraw.contract"),
        t("cancel.doneName", { name: values.name }),
        t("cancel.doneEmail", { email: values.email }),
      ]}
      note={t(signedIn ? "withdraw.doneNoteOwn" : "withdraw.doneNote")}
    />
  );
}

interface WithdrawalFieldsProps {
  values: WithdrawalState["values"];
  signedIn: boolean;
  /** Not `disabled`: Enter in a field sends the form, which keeps the focus. */
  readOnly: boolean;
}

// What § 356a (2) BGB lets the form ask for: the name, what names the contract,
// and where the acknowledgement goes. The email of the account is both of the
// last two.
function WithdrawalFields({
  values,
  signedIn,
  readOnly,
}: WithdrawalFieldsProps) {
  const t = useTranslations("billing.withdraw");
  return (
    <>
      <Field label={t("name")}>
        {(id) => (
          <Input
            id={id}
            name="name"
            required
            autoComplete="name"
            maxLength={CANCELLATION_NAME_MAX}
            defaultValue={values.name}
            readOnly={readOnly}
          />
        )}
      </Field>
      {signedIn ? (
        <p className="wrap-anywhere text-sm">
          {t("receipt", { email: values.email })}
        </p>
      ) : (
        <Field label={t("email")}>
          {(id) => (
            <Input
              id={id}
              name="email"
              type="email"
              required
              autoComplete="email"
              defaultValue={values.email}
              readOnly={readOnly}
            />
          )}
        </Field>
      )}
    </>
  );
}

// The withdrawal function of § 356a BGB (ADR 0042). It is there whether or not
// a contract runs, and after the fourteen days too: who withdraws in time is
// the operator's check, and a visitor must not learn whether an account has one.
export function WithdrawContractForm({ account }: WithdrawContractFormProps) {
  const t = useTranslations("billing.withdraw");
  const [state, formAction, isPending] = useWithdrawal(account);

  if (state.declaredAt) {
    return (
      <WithdrawalReceipt
        values={state.values}
        declaredAt={state.declaredAt}
        signedIn={account !== null}
      />
    );
  }

  return (
    <form action={formAction} className="space-y-4">
      <p>{t("contract")}</p>
      <WithdrawalFields
        values={state.values}
        signedIn={account !== null}
        readOnly={isPending}
      />
      {state.error && !isPending && <BilingualError error={state.error} />}
      <Button type="submit" pending={isPending}>
        {isPending && <Loader2 className="animate-spin" aria-hidden="true" />}
        {isPending ? t("pending") : t("submit")}
      </Button>
    </form>
  );
}
