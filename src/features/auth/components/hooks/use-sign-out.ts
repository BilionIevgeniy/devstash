import { useLocale } from "next-intl";
import { toast, type ExternalToast } from "sonner";

import { useErrorText } from "@/components/common/hooks/use-error-text";
import { fetchHasSession } from "@/features/auth/_internal/components/fetch-has-session";
import { signOutUser } from "@/features/auth/actions/sign-in";
import { leaveSession } from "@/features/auth/components/leave-session";
import { homePath } from "@/i18n/config";
import { isNavigationError } from "@/lib/errors/navigation-error";

const CHECK_TIMEOUT_MS = 5_000;

// Stays until it is closed. On a phone the menu sits in a modal sheet, under
// which the page takes no pointer: without the class the first tap on the
// close button would go through to the overlay.
const FAILED_TOAST: ExternalToast = {
  duration: Infinity,
  closeButton: true,
  className: "pointer-events-auto",
};

// Of the tab and not of a component: the account menu is there twice, in the
// sidebar and in the phone's drawer, which unmounts when it closes.
let isRunning = false;
// The message of the last failure, taken away when a new attempt starts, so a
// repeated one is announced again. An id of its own each time: Sonner carries
// out a dismiss some frames later, and with a fixed id that would take the
// message of an attempt that failed meanwhile.
let failedToast: string | number | undefined;

// Whether the session is over. A redirect comes from a render that saw none;
// after any other error the server is asked, since the answer may have been
// lost after it did its work. Not knowing is no.
async function endSession(): Promise<boolean> {
  try {
    await signOutUser();
    return true;
  } catch (error) {
    if (isNavigationError(error)) return true;
  }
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

  return async function signOut() {
    if (isRunning) return;
    isRunning = true;
    if (failedToast !== undefined) toast.dismiss(failedToast);
    try {
      if (await endSession()) leaveSession(home);
      else failedToast = toast.error(errorText("signOutFailed"), FAILED_TOAST);
    } finally {
      // Also after leaving: the browser may ask about unsaved changes first,
      // and the person may stay.
      isRunning = false;
    }
  };
}
