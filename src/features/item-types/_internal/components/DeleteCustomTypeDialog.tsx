import { useRef, type MouseEvent } from "react";
import { useTranslations } from "next-intl";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";

import { useDialogControl } from "@/components/common/hooks/dialogs/use-dialog-control";
import { DeleteConfirmFooter } from "@/components/common/DeleteConfirmFooter";
import { focusOnce } from "@/components/common/focus-once";
import { isDisplayed, tryFocus } from "@/components/common/reachable";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { deleteCustomType } from "@/features/item-types/actions/custom-type";
import type { CustomTypeRow } from "@/features/item-types/types";

interface DeleteCustomTypeDialogProps {
  type: CustomTypeRow;
  sync?: () => Promise<void>;
}

interface FocusTargets {
  /** The links of the next and of the previous type. */
  neighbours: (HTMLElement | null | undefined)[];
  title: HTMLElement | null | undefined;
}

// Read while the row of the deleted type still stands in the list.
function focusTargetsAround(trigger: HTMLElement | null): FocusTargets {
  const row = trigger?.closest("li");
  return {
    neighbours: [row?.nextElementSibling, row?.previousElementSibling].map(
      (neighbour) => neighbour?.querySelector("a"),
    ),
    title: row?.closest("section")?.querySelector("h2"),
  };
}

function focusFirstOf({ neighbours, title }: FocusTargets) {
  if (neighbours.some((link) => tryFocus(link))) return;
  if (title && isDisplayed(title)) focusOnce(title);
}

// A type with items cannot go (Item.typeId is required): the dialog says so
// and offers no delete; the service refuses it as well.
export function DeleteCustomTypeDialog({
  type,
  sync,
}: DeleteCustomTypeDialogProps) {
  const t = useTranslations();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const focusTargetsRef = useRef<FocusTargets | null>(null);
  const {
    isOpen,
    isPending,
    run,
    close,
    handleOpenChange,
    handleCloseAutoFocus,
  } = useDialogControl((event) => {
    // The trigger goes with its row, so Radix must not return the focus to it.
    event.preventDefault();
    if (focusTargetsRef.current) focusFirstOf(focusTargetsRef.current);
    toast.success(t("customTypes.toasts.deleted"));
  });
  const hasItems = type.itemCount > 0;

  function handleConfirm(event: MouseEvent<HTMLButtonElement>) {
    event.preventDefault();
    focusTargetsRef.current = focusTargetsAround(triggerRef.current);
    run(() => deleteCustomType(type.id), {
      onSuccess: close,
      failCode: "customTypeDeleteFailed",
      sync,
    });
  }

  return (
    <AlertDialog open={isOpen} onOpenChange={handleOpenChange}>
      <AlertDialogTrigger asChild>
        <Button
          ref={triggerRef}
          variant="ghost"
          size="icon"
          aria-label={t("customTypes.deleteLabel", { name: type.name })}
        >
          <Trash2 className="size-4" />
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent onCloseAutoFocus={handleCloseAutoFocus}>
        <AlertDialogHeader>
          <AlertDialogTitle>{t("customTypes.delete.title")}</AlertDialogTitle>
          <AlertDialogDescription>
            {hasItems
              ? t("customTypes.delete.hasItems", {
                  name: type.name,
                  count: type.itemCount,
                })
              : t("customTypes.delete.description", { name: type.name })}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <DeleteConfirmFooter
          isDeleting={isPending}
          onConfirm={hasItems ? undefined : handleConfirm}
        />
      </AlertDialogContent>
    </AlertDialog>
  );
}
