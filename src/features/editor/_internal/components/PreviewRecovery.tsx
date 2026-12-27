import { useRef } from "react";
import { useTranslations } from "next-intl";

import type { RecoveryFrameProps } from "@/components/common/lazy/recoverable";
import { ListLoadError } from "@/components/common/lists/ListLoadError";
import { Skeleton } from "@/components/ui/skeleton";
import type { MarkdownPreviewProps } from "@/features/editor/_internal/components/MarkdownPreview";

// In place of a preview whose chunk did not load: the source stays readable,
// so a failed load costs the formatting and not the text.
export function PreviewRecovery({
  partProps,
  part,
  hasFailed,
  onRetry,
}: RecoveryFrameProps<MarkdownPreviewProps>) {
  const t = useTranslations("editor");
  const frameRef = useRef<HTMLDivElement>(null);

  // Try again goes away with its message, so the focus moves to the frame,
  // which stays when the preview comes.
  function retry() {
    frameRef.current?.focus({ preventScroll: true });
    onRetry();
  }

  return (
    <div ref={frameRef} tabIndex={-1} className="outline-none">
      {part ??
        (hasFailed ? (
          <>
            <ListLoadError message={t("previewLoadFailed")} onRetry={retry} />
            <p className="text-sm wrap-anywhere whitespace-pre-wrap">
              {partProps.value}
            </p>
          </>
        ) : (
          <div role="status" aria-label={t("previewLoading")}>
            <Skeleton className="h-16 w-full" />
          </div>
        ))}
    </div>
  );
}
