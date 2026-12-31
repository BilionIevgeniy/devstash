import {
  useLayoutEffect,
  useRef,
  type FocusEvent,
  type KeyboardEvent,
  type RefObject,
} from "react";

import { tryFocus } from "@/components/common/reachable";
import type { UploadState } from "@/features/files/_internal/components/hooks/use-file-upload";

// Keeps the focus in the upload field when a change of state takes the focused
// control away: the control that stands in its place takes it. A focus that is
// elsewhere stays there.
export function useUploadFocus(
  rootRef: RefObject<HTMLElement | null>,
  state: UploadState,
) {
  const isInsideRef = useRef(false);

  // A layout effect, so it runs before the dialog around the form answers the
  // removed control by taking the focus itself (Radix's FocusScope). On every
  // new state, not status: a refused file takes Retry away within `failed`.
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root || !isInsideRef.current) return;
    if (document.activeElement !== document.body) return;
    // The button first: after a failure Retry stands below the zone.
    isInsideRef.current =
      tryFocus(root.querySelector<HTMLElement>("button")) ||
      tryFocus(root.querySelector<HTMLElement>("[role=button]"));
  }, [rootRef, state]);

  return {
    onFocus: () => {
      isInsideRef.current = true;
    },
    // The file picker takes the focus from the window: a blur too, but the
    // element is still the active one. A removed element reports no blur.
    onBlur: (event: FocusEvent) => {
      if (document.activeElement !== event.target) isInsideRef.current = false;
    },
    // An Enter still held arrives at the control the focus moved to: held on
    // Retry, it would cancel the attempt it has just started.
    onKeyDown: (event: KeyboardEvent) => {
      if (event.repeat && event.key === "Enter") event.preventDefault();
    },
  };
}
