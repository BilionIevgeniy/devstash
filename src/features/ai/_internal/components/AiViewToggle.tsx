"use client";

import { Button } from "@/components/ui/button";
import { useTranslations } from "next-intl";
import type { AiStreamView } from "@/features/ai/_internal/components/hooks/use-ai-text-stream";

interface AiViewToggleProps {
  view: AiStreamView;
  onChange: (view: AiStreamView) => void;
  /** "Code" and "Explain", or "Original" and "Optimized". */
  labels: Record<AiStreamView, string>;
  /** A save of the answer runs: the view waits for it. */
  isBlocked?: boolean;
}

const VIEWS: AiStreamView[] = ["source", "answer"];

// Two pressed-state buttons, not tabs: the buttons sit in the editor's header
// and the panel in its body, so tab and panel could not point at each other.
export function AiViewToggle({
  view,
  onChange,
  labels,
  isBlocked = false,
}: AiViewToggleProps) {
  const t = useTranslations("ai");
  return (
    <div
      role="group"
      aria-label={t("view")}
      className="flex rounded-md bg-muted"
    >
      {VIEWS.map((value) => (
        <Button
          key={value}
          type="button"
          variant={view === value ? "secondary" : "ghost"}
          size="xs"
          aria-pressed={view === value}
          pending={isBlocked}
          onClick={() => onChange(value)}
        >
          {labels[value]}
        </Button>
      ))}
    </div>
  );
}
