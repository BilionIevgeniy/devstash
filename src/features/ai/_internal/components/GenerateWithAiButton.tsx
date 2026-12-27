"use client";
import { useTranslations } from "next-intl";

import type { RefObject } from "react";
import { Loader2, Sparkles } from "lucide-react";

import { Button } from "@/components/ui/button";
import { AI_ICON_CLASS } from "@/features/ai/_internal/components/suggestion-classes";

interface GenerateWithAiButtonProps {
  /** What it generates, heard only by a screen reader: "for tags". */
  target: string;
  /** The id of the `AiDataNote` that says where the content goes. */
  describedBy: string;
  isPending: boolean;
  disabled: boolean;
  onClick: () => void;
  ref: RefObject<HTMLButtonElement | null>;
}

// The AI button in a field's label row. The visible text is the same for every
// field; the hidden suffix tells a screen reader which one, and keeps the
// visible text at the start of the name for voice control. The negative
// margin keeps the row at the label's height. While a request runs it is
// aria-disabled, not disabled, so it keeps the focus, and a click does nothing.
export function GenerateWithAiButton({
  target,
  describedBy,
  isPending,
  disabled,
  onClick,
  ref,
}: GenerateWithAiButtonProps) {
  const t = useTranslations("ai.generate");
  return (
    <Button
      ref={ref}
      type="button"
      variant="ghost"
      size="xs"
      className="-my-0.5 aria-disabled:opacity-50"
      aria-describedby={describedBy}
      aria-disabled={isPending}
      disabled={disabled}
      onClick={() => {
        if (!isPending) onClick();
      }}
    >
      {isPending ? (
        <Loader2 className="animate-spin" aria-hidden />
      ) : (
        <Sparkles className={AI_ICON_CLASS} aria-hidden />
      )}
      {isPending ? t("pending") : t("idle")}
      <span className="sr-only"> {target}</span>
    </Button>
  );
}
