import { useState } from "react";

import { focusOnce } from "@/components/common/focus-once";
import type { DialogControl } from "@/components/common/hooks/dialogs/use-dialog-control";
import { MAIN_CONTENT_ID } from "@/components/common/main-content";
import { tryFocus } from "@/components/common/reachable";

type CollectionDialog = "edit" | "delete";

// The control goes with its card, or its page, once the collection is deleted.
// The focus then starts from the content, not from the body.
function focusOpener(opener: HTMLElement | null) {
  if (tryFocus(opener)) return;
  const main = document.getElementById(MAIN_CONTENT_ID);
  if (main) focusOnce(main, { preventScroll: true });
}

// The open dialog of a collection and the control that opened it, shared by
// the page header and the card menu.
export function useCollectionDialogs() {
  const [openDialogName, setOpenDialogName] = useState<CollectionDialog | null>(
    null,
  );
  const [trigger, setTrigger] = useState<HTMLElement | null>(null);

  function openDialog(name: CollectionDialog, opener: HTMLElement | null) {
    setTrigger(opener);
    setOpenDialogName(name);
  }

  function dialogState(name: CollectionDialog): DialogControl {
    return {
      open: openDialogName === name,
      onOpenChange: (open) => setOpenDialogName(open ? name : null),
      returnFocus: () => focusOpener(trigger),
    };
  }

  return {
    isAnyOpen: openDialogName !== null,
    openDialog,
    editDialog: dialogState("edit"),
    deleteDialog: dialogState("delete"),
  };
}
