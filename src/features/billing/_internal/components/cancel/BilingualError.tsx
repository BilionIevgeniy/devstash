import { createTranslator } from "next-intl";

import { useErrorText } from "@/components/common/hooks/use-error-text";
import type { ErrorRef } from "@/i18n/error-codes";
import { errorTextFrom } from "@/i18n/error-text";
import deErrors from "@/i18n/messages/de/errors.json";

// The page is one page for every visitor (ADR 0032), so a refusal is said in
// German and in English like its labels; the provider holds English only.
const germanErrorText = errorTextFrom(
  createTranslator({
    locale: "de",
    messages: { errors: deErrors },
    namespace: "errors",
  }),
);

export function BilingualError({ error }: { error: ErrorRef }) {
  const errorText = useErrorText();
  return (
    <p role="alert" className="text-sm text-destructive">
      <span lang="de">{germanErrorText(error)}</span> /{" "}
      <span lang="en">{errorText(error)}</span>
    </p>
  );
}
