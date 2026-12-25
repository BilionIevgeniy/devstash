import { useEffect, useLayoutEffect, useRef, useState } from "react";

// A toast that confirms a change of the screen, shown once that change is on
// it ("a notification never runs ahead of the screen"). Sonner sits outside
// React, so a toast called inside a transition shows before the transition
// commits. `queue` is called in the same transition as the update that
// changes the screen (closing a form): its counter commits with it, and the
// effect after that commit shows the toast. A form that the commit removes
// runs no effect but its cleanup, which runs before React takes the form's
// elements out of the page: the toast then waits a microtask, past the
// commit. Called once the component is gone (another item opened during the
// save), it shows at once: nothing on the screen can run ahead of it.
//
// One slot: a second `queue` before the commit replaces the first. A toast
// whose transition never commits (its render threw) shows when its component
// goes. The flag
// and the flush share one layout effect, so a route hidden by <Activity> and
// shown again (ADR 0037) neither loses a toast nor shows it twice.
export function useToastAfterCommit(): (show: () => void) => void {
  const [queued, setQueued] = useState(0);
  const pendingRef = useRef<(() => void) | null>(null);
  const mountedRef = useRef(false);

  function take(): (() => void) | null {
    const show = pendingRef.current;
    pendingRef.current = null;
    return show;
  }

  useLayoutEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      const show = take();
      if (show) queueMicrotask(show);
    };
  }, []);

  useEffect(() => {
    take()?.();
  }, [queued]);

  return (show) => {
    if (!mountedRef.current) {
      show();
      return;
    }
    pendingRef.current = show;
    setQueued((count) => count + 1);
  };
}
