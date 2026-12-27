import { useRef } from "react";

import { ItemDrawerProvider } from "@/features/items/components/drawer/ItemDrawerProvider";
import { PaletteFrame } from "@/features/search/_internal/components/PaletteFrame";
import { PaletteResults } from "@/features/search/_internal/components/PaletteResults";

export interface PaletteDialogProps {
  isOpen: boolean;
  onClose: () => void;
  /** The dialog has no Radix trigger, so it hands the focus back here. */
  onReturnFocus: () => void;
}

// The palette and the drawer it opens. The provider is its own, not the page's:
// it gives every page the same drawer, and it sits inside this lazy file so the
// drawer's code stays out of the shell's bundle. It stays mounted while closed,
// so the drawer outlives the palette.
export function PaletteDialog({
  isOpen,
  onClose,
  onReturnFocus,
}: PaletteDialogProps) {
  const drawerHasFocusRef = useRef(false);

  function handlePaletteCloseAutoFocus(event: Event) {
    event.preventDefault();
    if (drawerHasFocusRef.current) {
      drawerHasFocusRef.current = false;
      return;
    }
    onReturnFocus();
  }

  function handleDrawerCloseAutoFocus(event: Event) {
    event.preventDefault();
    onReturnFocus();
  }

  return (
    <ItemDrawerProvider onSheetCloseAutoFocus={handleDrawerCloseAutoFocus}>
      <PaletteFrame
        isOpen={isOpen}
        onClose={onClose}
        onCloseAutoFocus={handlePaletteCloseAutoFocus}
      >
        <PaletteResults
          onClose={onClose}
          onDrawerOpen={() => {
            drawerHasFocusRef.current = true;
          }}
        />
      </PaletteFrame>
    </ItemDrawerProvider>
  );
}
