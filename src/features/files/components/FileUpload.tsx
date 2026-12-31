"use client";
import { useTranslations } from "next-intl";

import { RotateCcw } from "lucide-react";
import { useRef } from "react";

import { useErrorText } from "@/components/common/hooks/use-error-text";
import { Button } from "@/components/ui/button";
import { DropZone } from "@/features/files/_internal/components/DropZone";
import { UploadProgress } from "@/features/files/_internal/components/UploadProgress";
import {
  useFileUpload,
  type UploadState,
} from "@/features/files/_internal/components/hooks/use-file-upload";
import { useUploadFocus } from "@/features/files/_internal/components/hooks/use-upload-focus";
import type { FileKind } from "@/features/files/domain/file-rules";
import type { UploadedFile } from "@/features/files/types";

interface FileUploadProps {
  kind: FileKind;
  /** Called with the finished upload, or null when it is removed or restarted. */
  onChange: (upload: UploadedFile | null) => void;
  disabled?: boolean;
}

// What a screen reader is told: the start and the end, no percentages, which
// would speak without end. A failure is an alert of its own.
function useUploadStatusText(state: UploadState): string {
  const t = useTranslations("files");
  if (state.status === "uploading") {
    return t("started", { name: state.file.name });
  }
  if (state.status === "done") return t("finished", { name: state.file.name });
  return "";
}

// The browser sends the file straight to R2 through a signed PUT, so the
// progress is the browser's own. Unmounting aborts a running upload, so a
// closed dialog or a switched type never keeps sending.
export function FileUpload({ kind, onChange, disabled }: FileUploadProps) {
  const { state, upload, reset } = useFileUpload(kind, onChange);
  const rootRef = useRef<HTMLDivElement>(null);
  const focusProps = useUploadFocus(rootRef, state);
  const statusText = useUploadStatusText(state);

  return (
    <div ref={rootRef} {...focusProps}>
      {state.status === "uploading" || state.status === "done" ? (
        <UploadProgress
          file={state.file}
          progress={state.status === "uploading" ? state.progress : null}
          kind={kind}
          disabled={disabled}
          onRemove={reset}
        />
      ) : (
        <UploadStart
          kind={kind}
          disabled={disabled}
          failure={state.status === "failed" ? state : null}
          onFile={(file) => void upload(file)}
        />
      )}
      <p role="status" className="sr-only">
        {statusText}
      </p>
    </div>
  );
}

interface UploadStartProps {
  kind: FileKind;
  disabled?: boolean;
  failure: Extract<UploadState, { status: "failed" }> | null;
  onFile: (file: File) => void;
}

// The zone, and what went wrong with the last try.
function UploadStart({ kind, disabled, failure, onFile }: UploadStartProps) {
  const t = useTranslations("files");
  const errorText = useErrorText();
  const failedFile = failure?.file;

  return (
    <div className="space-y-2">
      <DropZone kind={kind} disabled={disabled} onFile={onFile} />
      {failure && (
        <div className="flex items-center gap-2 text-sm text-destructive">
          {/* A new element for each failure, or the same words again would
              change nothing and nothing would be spoken. */}
          <span key={failure.attempt} role="alert" className="flex-1">
            {errorText(failure.error)}
          </span>
          {failedFile && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => onFile(failedFile)}
            >
              <RotateCcw />
              {t("retry")}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
