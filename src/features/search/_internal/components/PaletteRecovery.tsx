import { useTranslations } from "next-intl";

import type { RecoveryFrameProps } from "@/components/common/lazy/recoverable";
import { ListLoadError } from "@/components/common/lists/ListLoadError";
import type { PaletteDialogProps } from "@/features/search/_internal/components/PaletteDialog";
import { PaletteFrame } from "@/features/search/_internal/components/PaletteFrame";
import { PaletteLoading } from "@/features/search/_internal/components/PaletteLoading";

// In place of a palette whose chunk did not load: nothing while it is closed,
// and a dialog that loads it again, or says that it could not, once it opens.
export function PaletteRecovery({
  partProps: { isOpen, onClose, onReturnFocus },
  part,
  hasFailed,
  onRetry,
}: RecoveryFrameProps<PaletteDialogProps>) {
  const t = useTranslations("search");

  if (part) return part;

  // Still open means the palette has come and takes this dialog's place: the
  // focus is in its search field, and must not go back to the top bar.
  function handleCloseAutoFocus(event: Event) {
    event.preventDefault();
    if (!isOpen) onReturnFocus();
  }

  return (
    <PaletteFrame
      isOpen={isOpen}
      onClose={onClose}
      onCloseAutoFocus={handleCloseAutoFocus}
    >
      {hasFailed ? (
        <div className="p-4 text-center">
          <ListLoadError message={t("loadFailed")} onRetry={onRetry} />
        </div>
      ) : (
        <PaletteLoading />
      )}
    </PaletteFrame>
  );
}
