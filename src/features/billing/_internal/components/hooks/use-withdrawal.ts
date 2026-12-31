import { useActionState } from "react";

import {
  declareWithdrawal,
  withdrawOwnContract,
} from "@/features/billing/actions/withdrawal";
import type { ErrorRef } from "@/i18n/error-codes";
import { isNavigationError } from "@/lib/errors/navigation-error";
import { thrownCode } from "@/lib/errors/thrown-code";

export interface WithdrawalValues {
  name: string;
  email: string;
}

export interface WithdrawalState {
  values: WithdrawalValues;
  error: ErrorRef | null;
  /** Set once the withdrawal is in: the screen shows its record. */
  declaredAt: string | null;
}

// The § 356a form as a plain form, like the cancellation's (useCancellation):
// a refused or failed withdrawal keeps what was typed. Signed in, the account's
// name and email are there to confirm.
export function useWithdrawal(account: WithdrawalValues | null) {
  async function submit(
    previous: WithdrawalState,
    form: FormData,
  ): Promise<WithdrawalState> {
    const name = String(form.get("name") ?? "");
    const email = account?.email ?? String(form.get("email") ?? "");
    const values = { name, email };
    try {
      const result = account
        ? await withdrawOwnContract({ name })
        : await declareWithdrawal(values);
      return result.success
        ? { values, error: null, declaredAt: result.data.declaredAt }
        : { values, error: result, declaredAt: null };
    } catch (error) {
      if (isNavigationError(error)) throw error;
      return {
        ...previous,
        values,
        error: { error: thrownCode(error, "generic") },
      };
    }
  }

  return useActionState(submit, {
    values: account ?? { name: "", email: "" },
    error: null,
    declaredAt: null,
  });
}
