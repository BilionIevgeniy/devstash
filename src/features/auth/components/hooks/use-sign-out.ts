import { useRef } from "react";
import { useLocale } from "next-intl";
import { toast } from "sonner";

import { useErrorText } from "@/components/common/hooks/use-error-text";
import { fetchHasSession } from "@/features/auth/_internal/components/fetch-has-session";
import { signOutUser } from "@/features/auth/actions/sign-in";
import { leaveSession } from "@/features/auth/components/leave-session";
import { homePath } from "@/i18n/config";
import { isNavigationError } from "@/lib/errors/navigation-error";

const CHECK_TIMEOUT_MS = 5_000;

// Whether the session is over after a sign-out that failed: a redirect comes
// from a render that saw none; for any other error the server is asked, since
// the answer may have been lost after it did its work. Not knowing is no.
async function hasEnded(error: unknown): Promise<boolean> {
  if (isNavigationError(error)) return true;
  try {
    return !(await fetchHasSession(AbortSignal.timeout(CHECK_TIMEOUT_MS)));
  } catch {
    return false;
  }
}

// The sign-out of the account menu: the action ends the session, then the
// browser loads the homepage of the user's language as a new document
// (leaveSession, ADR 0037). The action's cookie deletion re-renders the page,
// which can redirect to sign-in on its own: that is left the same way, never
// followed as a soft navigation, which would keep the user's pages for Back.
// A failure leaves only when the session is over all the same. Otherwise the
// page stays and says so until it is read: on the homepage the person would
// believe to be signed out, with the account open for the next one.
// No pending mark, since the menu closes on the click; a second call while one
// runs does nothing: the check of the first would answer with the cookie that
// the second has just removed.
export function useSignOut(): () => Promise<void> {
  const home = homePath(useLocale());
  const errorText = useErrorText();
  const isRunning = useRef(false);
  // The message of the last failure, taken away when a new attempt starts, so a
  // repeated one is announced again. An id of its own each time: Sonner carries
  // out a dismiss one frame later, and with a fixed id that would take the
  // message of an attempt that failed within the frame.
  const failedToast = useRef<string | number | null>(null);

  return async function signOut() {
    if (isRunning.current) return;
    isRunning.current = true;
    if (failedToast.current !== null) toast.dismiss(failedToast.current);
    try {
      await signOutUser();
    } catch (error) {
      if (!(await hasEnded(error))) {
        isRunning.current = false;
        failedToast.current = toast.error(errorText("signOutFailed"), {
          duration: Infinity,
          closeButton: true,
        });
        return;
      }
    }
    leaveSession(home);
  };
}
