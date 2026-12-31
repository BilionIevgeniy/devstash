import { useEffect, useRef, useState } from "react";

import { startPut } from "@/features/files/_internal/components/put-file";
import { requestUpload } from "@/features/files/actions/upload";
import {
  checkDeclaredFile,
  type FileKind,
} from "@/features/files/domain/file-rules";
import type { UploadedFile } from "@/features/files/types";
import type { ErrorRef } from "@/i18n/error-codes";
import { fail } from "@/lib/errors/action-result";
import { isNavigationError } from "@/lib/errors/navigation-error";
import { thrownCode } from "@/lib/errors/thrown-code";

// The router is already leaving the page (a session that ended).
const NAVIGATING = "navigating";

const UPLOAD_FAILED = "uploadFailed";

export type UploadState =
  | { status: "idle" }
  | { status: "uploading"; file: File; progress: number }
  /** `attempt` tells two failures with the same words apart. */
  | { status: "failed"; file: File | null; error: ErrorRef; attempt: number }
  | { status: "done"; file: File };

// A request that failed itself (the connection, a server error) is a failure
// like a refusal, so the upload ends as failed instead of staying at 0%. The
// redirect of a signed-out caller rejects too: the router navigates on its own,
// so it is no failure.
async function requestSignedUpload(input: Parameters<typeof requestUpload>[0]) {
  try {
    return await requestUpload(input);
  } catch (error) {
    if (isNavigationError(error)) return NAVIGATING;
    return fail(thrownCode(error, UPLOAD_FAILED));
  }
}

// The upload of one file: checked, signed by the server, then sent by the
// browser straight to R2. Unmounting aborts a running upload, so a closed
// dialog or a switched type never keeps sending.
export function useFileUpload(
  kind: FileKind,
  onChange: (upload: UploadedFile | null) => void,
) {
  const [state, setState] = useState<UploadState>({ status: "idle" });
  const requestRef = useRef<XMLHttpRequest | null>(null);
  // Bumped by every new upload, reset and unmount, so an attempt still
  // waiting for its signed URL does not start the PUT afterwards.
  const attemptRef = useRef(0);

  useEffect(
    () => () => {
      attemptRef.current += 1;
      requestRef.current?.abort();
    },
    [],
  );

  async function upload(file: File) {
    requestRef.current?.abort();
    const attempt = ++attemptRef.current;
    onChange(null);

    const check = checkDeclaredFile(kind, file.name, file.size);
    if ("error" in check) {
      setState({ status: "failed", file: null, error: check, attempt });
      return;
    }

    setState({ status: "uploading", file, progress: 0 });
    const signed = await requestSignedUpload({
      kind,
      fileName: file.name,
      size: file.size,
    });
    if (attempt !== attemptRef.current || signed === NAVIGATING) return;
    if (!signed.success) {
      setState({ status: "failed", file, error: signed, attempt });
      return;
    }

    const { uploadUrl, key, contentType } = signed.data;
    requestRef.current = startPut({
      url: uploadUrl,
      file,
      contentType,
      onProgress: (progress) =>
        setState({ status: "uploading", file, progress }),
      onDone: (isOk) => {
        requestRef.current = null;
        if (!isOk) {
          const error = { error: UPLOAD_FAILED } as const;
          setState({ status: "failed", file, error, attempt });
          return;
        }
        setState({ status: "done", file });
        onChange({ key, fileName: file.name });
      },
    });
  }

  function reset() {
    attemptRef.current += 1;
    requestRef.current?.abort();
    requestRef.current = null;
    setState({ status: "idle" });
    onChange(null);
  }

  return { state, upload, reset };
}
