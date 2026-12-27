import type { ReactNode } from "react";
import { useTranslations } from "next-intl";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface PaletteFrameProps {
  isOpen: boolean;
  onClose: () => void;
  /** The dialog has no Radix trigger, so the caller says where the focus goes. */
  onCloseAutoFocus: (event: Event) => void;
  children: ReactNode;
}

// The dialog around the palette, and around what stands in for it while its
// chunk is missing: the same box, so nothing jumps when one replaces the other.
export function PaletteFrame({
  isOpen,
  onClose,
  onCloseAutoFocus,
  children,
}: PaletteFrameProps) {
  const t = useTranslations("search");
  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        showCloseButton={false}
        className="top-1/3 translate-y-0 overflow-hidden rounded-xl! p-0 sm:max-w-xl"
        onCloseAutoFocus={onCloseAutoFocus}
      >
        <DialogHeader className="sr-only">
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription>{t("description")}</DialogDescription>
        </DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  );
}
