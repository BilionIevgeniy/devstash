import { useTranslations } from "next-intl";
import { useTransition } from "react";
import { toast } from "sonner";

import { useToastAfterCommit } from "@/components/common/hooks/dialogs/use-toast-after-commit";
import { useErrorText } from "@/components/common/hooks/use-error-text";
import { callAction } from "@/features/items/_internal/components/form/call-action";
import { updateItem } from "@/features/items/actions/item";
import { useSyncItemQueries } from "@/features/items/components/hooks/use-item-queries";
import type { AiGeneratedClaims } from "@/features/items/domain/ai-marks";
import {
  typeFieldValues,
  type ItemFormValues,
} from "@/features/items/domain/item-changes";
import {
  parseTagInput,
  type EditableFields,
} from "@/features/items/domain/item-fields";
import type { ItemDetailJson } from "@/features/items/types";

// Only the fields of this type are sent, so a hidden field is never cleared.
function updatePayload(
  fields: EditableFields,
  values: ItemFormValues,
  aiGenerated: AiGeneratedClaims,
) {
  return {
    title: values.title,
    description: values.description,
    tags: parseTagInput(values.tags),
    collectionIds: values.collectionIds,
    ...typeFieldValues(fields, values),
    aiGenerated,
  };
}

// The save of the edit form: a field the server would refuse stops here, the
// rest goes to the action, and the form closes in the commit that brings the
// refreshed page.
export function useItemSave(
  itemId: string,
  fields: EditableFields,
  /** Stops a form the server would refuse, at the field (useItemFormCheck). */
  rejectInvalid: (values: ItemFormValues) => boolean,
  onSaved: (detail: ItemDetailJson) => void,
) {
  const t = useTranslations("items.toasts");
  const errorText = useErrorText();
  const syncItems = useSyncItemQueries();
  const [isSaving, startSaving] = useTransition();
  const queueToast = useToastAfterCommit();

  /** aiGenerated: what the form claims came from the AI unchanged (ADR 0027). */
  function save(values: ItemFormValues, aiGenerated: AiGeneratedClaims) {
    if (rejectInvalid(values)) return;
    startSaving(async () => {
      const saved = await callAction(
        () => updateItem(itemId, updatePayload(fields, values, aiGenerated)),
        "itemSaveFailed",
        errorText,
      );
      if (!saved) return;

      // The cached detail and rows take the saved text before the form closes.
      await syncItems({ kind: "saved", detail: saved });
      // After the await this is no longer part of the transition, so it is
      // wrapped again: the form closes in the commit that brings the refreshed
      // page, and the toast waits for that commit (useToastAfterCommit).
      startSaving(() => {
        onSaved(saved);
        queueToast(() => toast.success(t("saved")));
      });
    });
  }

  return { isSaving, save };
}
