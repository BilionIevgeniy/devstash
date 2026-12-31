"use client";

import { Printer } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useId, useRef } from "react";

import { focusOnce } from "@/components/common/focus-once";
import { Button } from "@/components/ui/button";

interface DeclarationReceiptProps {
  title: string;
  lines: string[];
  note: string;
}

// What the consumer declared and when (§ 312k (3), § 356a BGB), on screen to
// print or save: the email may not reach an address that has no account. It
// takes the place of the form, so it takes the focus the form's button had, and
// a screen reader reads its title. Once: a page that comes back from hidden
// runs its effects again (ADR 0037) and must not pull the focus here.
export function DeclarationReceipt({
  title,
  lines,
  note,
}: DeclarationReceiptProps) {
  const t = useTranslations("billing.cancel");
  const headingId = useId();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const hasTakenFocus = useRef(false);

  useEffect(() => {
    if (!headingRef.current || hasTakenFocus.current) return;
    hasTakenFocus.current = true;
    focusOnce(headingRef.current);
  }, []);

  return (
    <section
      aria-labelledby={headingId}
      className="space-y-3 rounded-lg border p-6"
    >
      <h2
        id={headingId}
        ref={headingRef}
        className="text-xl font-semibold outline-none"
      >
        {title}
      </h2>
      {lines.map((line) => (
        <p key={line} className="wrap-break-word">
          {line}
        </p>
      ))}
      <p className="text-sm text-muted-foreground">{note}</p>
      <Button
        variant="outline"
        onClick={() => window.print()}
        className="print:hidden"
      >
        <Printer aria-hidden="true" />
        {t("print")}
      </Button>
    </section>
  );
}
