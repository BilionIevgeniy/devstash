"use client";
import { useTranslations } from "next-intl";

import { useEffect, useRef, type RefObject } from "react";
import { Check, Sparkles, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  ACCEPT_CLASS,
  AI_ICON_CLASS,
  DISMISS_CLASS,
  SUGGESTION_FRAME_CLASS,
} from "@/features/ai/_internal/components/suggestion-classes";
import { takeFocusFrom } from "@/features/ai/_internal/components/take-focus";
import { aiMarkProps } from "@/features/ai/domain/marking";
import { cn } from "@/lib/utils";

interface SummaryPreviewProps {
  summary: string;
  /** The field has text, which Accept would replace. */
  replaces: boolean;
  /** A new summary is on its way: this one cannot be accepted any more. */
  isPending: boolean;
  /** Changes once per answer; the focus then moves to Accept. */
  answerId: number;
  onAccept: () => void;
  onDismiss: () => void;
  /** Takes the focus back after Accept or Dismiss. */
  fallbackFocusRef: RefObject<HTMLButtonElement | null>;
}

// The summary before it goes into the field. A new answer moves the focus from
// the Generate button to Accept; Accept and Dismiss remove the preview and give
// it back to Generate.
export function SummaryPreview({
  summary,
  replaces,
  isPending,
  answerId,
  onAccept,
  onDismiss,
  fallbackFocusRef,
}: SummaryPreviewProps) {
  const t = useTranslations("ai.summary");
  const acceptRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    takeFocusFrom(fallbackFocusRef.current, acceptRef.current);
  }, [answerId, fallbackFocusRef]);

  function handle(action: () => void) {
    action();
    fallbackFocusRef.current?.focus();
  }

  return (
    <section
      aria-label={t("suggested")}
      className={cn("space-y-2 p-3 text-sm", SUGGESTION_FRAME_CLASS)}
    >
      <p className="flex gap-2">
        <Sparkles
          className={cn("mt-0.5 size-3.5 shrink-0", AI_ICON_CLASS)}
          aria-hidden
        />
        <span {...aiMarkProps(true)}>{summary}</span>
      </p>
      <div className="flex flex-wrap items-center justify-end gap-1">
        {replaces && (
          <p className="mr-auto text-xs text-muted-foreground">{t("hint")}</p>
        )}
        <Button
          ref={acceptRef}
          type="button"
          variant="ghost"
          size="xs"
          className={ACCEPT_CLASS}
          disabled={isPending}
          onClick={() => handle(onAccept)}
        >
          <Check aria-hidden />
          {t("accept")}
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="xs"
          className={DISMISS_CLASS}
          onClick={() => handle(onDismiss)}
        >
          <X aria-hidden />
          {t("dismiss")}
        </Button>
      </div>
    </section>
  );
}
