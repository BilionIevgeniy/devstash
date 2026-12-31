import { startTransition, useOptimistic } from "react";
import { toast } from "sonner";

import { useErrorText } from "@/components/common/hooks/use-error-text";
import type { ToggleOptions } from "@/features/items/components/hooks/use-item-drawer";
import type { PlainErrorCode } from "@/i18n/error-codes";
import type { ActionResult } from "@/lib/errors/action-result";
import { isNavigationError } from "@/lib/errors/navigation-error";
import { thrownCode } from "@/lib/errors/thrown-code";

const NO_OVERRIDES: ReadonlyMap<string, boolean> = new Map();

interface Override {
  id: string;
  value: boolean;
}

interface ToggleConfig {
  /** Shown when the action throws; a refused result shows its own code. */
  failCode: PlainErrorCode;
  /** The cache follows the saved value, awaited before the transition ends. */
  sync: (id: string, value: boolean) => Promise<void>;
  /** The provider's own state, updated in a transition of its own. */
  onSaved: (id: string, value: boolean) => void;
  /** The toast of a saved value; `undo` sets it back. */
  notify: (
    id: string,
    value: boolean,
    options: ToggleOptions | undefined,
    undo: () => void,
  ) => void;
}

// A flag of a provider's cards and drawer (the star, the pin). The value shows
// while the transition runs: on success the action's refresh brings the fresh
// page and `sync` fixes the cached lists (ADR 0025) before it ends, so a row
// the override hid is gone by then; on failure the override goes and the flag
// falls back. `onSaved` must land before the override goes, or a copy of the
// item (the drawer's) shows the old value for a moment: it runs in a
// transition of its own, after the await and inside the outer one, which
// React commits before the outer transition ends (e2e/favorites.spec.ts
// records every value of the drawer's star). The toast waits for the cache,
// so it never runs ahead of the list.
export function useOptimisticToggle(
  action: (id: string, value: boolean) => Promise<ActionResult>,
  { failCode, sync, onSaved, notify }: ToggleConfig,
) {
  const errorText = useErrorText();
  const [overrides, addOverride] = useOptimistic(
    NO_OVERRIDES,
    (current, { id, value }: Override) => new Map(current).set(id, value),
  );

  function toggle(id: string, value: boolean, options?: ToggleOptions) {
    startTransition(async () => {
      addOverride({ id, value });
      try {
        const result = await action(id, value);
        if (!result.success) {
          toast.error(errorText(result));
          return;
        }
        await sync(id, value);
        startTransition(() => onSaved(id, value));
        notify(id, value, options, () => toggle(id, !value));
      } catch (error) {
        if (isNavigationError(error)) return;
        toast.error(errorText(thrownCode(error, failCode)));
      }
    });
  }

  return { overrides, toggle };
}
