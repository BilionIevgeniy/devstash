"use client";

import {
  createContext,
  use,
  useContext,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { toast } from "sonner";

import { useTranslations } from "next-intl";

import { useErrorText } from "@/components/common/hooks/use-error-text";
import { updateEditorPreferences } from "@/features/editor/_internal/actions/preferences";
import {
  NEW_SAVE_TRACKER,
  settleSave,
  startSave,
} from "@/features/editor/_internal/domain/preference-save";
import type { EditorPreferences } from "@/features/editor/_internal/domain/preferences";
import type { ErrorRef } from "@/i18n/error-codes";
import { isNavigationError } from "@/lib/errors/navigation-error";
import { toastOutdatedPage } from "@/components/common/toast-thrown";
import { thrownCode } from "@/lib/errors/thrown-code";

const SAVE_FAILED = {
  error: "preferencesSaveFailed",
} as const satisfies ErrorRef;

// One toast for all saves, so quick changes replace it instead of stacking.
const TOAST_ID = "editor-preferences";

interface EditorPreferencesContextValue {
  /** The read started by the layout, used until the user changes something. */
  loaded: Promise<EditorPreferences>;
  /** What the user last chose this session: null means use `loaded`. */
  current: EditorPreferences | null;
  update: (next: EditorPreferences) => void;
}

interface EditorPreferencesProviderProps {
  /** Not awaited by the layout, so the shell does not wait for the read. */
  preferences: Promise<EditorPreferences>;
  children: ReactNode;
}

const EditorPreferencesContext =
  createContext<EditorPreferencesContextValue | null>(null);

// Suspends while the read is pending, so a caller needs a Suspense above it.
export function useEditorPreferences() {
  const context = useContext(EditorPreferencesContext);
  if (!context) {
    throw new Error(
      "useEditorPreferences must be used inside EditorPreferencesProvider",
    );
  }
  return {
    preferences: context.current ?? use(context.loaded),
    update: context.update,
  };
}

export function EditorPreferencesProvider({
  preferences,
  children,
}: EditorPreferencesProviderProps) {
  const t = useTranslations("editor");
  const [current, setCurrent] = useState<EditorPreferences | null>(null);
  const tracker = useRef(NEW_SAVE_TRACKER);
  const errorText = useErrorText();

  async function update(next: EditorPreferences) {
    tracker.current = startSave(tracker.current);
    const request = tracker.current.latestRequest;
    setCurrent(next);

    let error: ErrorRef | null;
    try {
      const result = await updateEditorPreferences(next);
      error = result.success ? null : result;
    } catch (thrown) {
      // A session that ended: the router is leaving, nothing to roll back.
      if (isNavigationError(thrown)) return;
      error = { error: thrownCode(thrown, SAVE_FAILED.error) };
    }

    const settled = settleSave(tracker.current, {
      request,
      next,
      succeeded: !error,
    });
    tracker.current = settled.tracker;

    if (settled.outcome.show === "saved") {
      toast.success(t("saved"), { id: TOAST_ID });
    } else if (settled.outcome.show === "failed") {
      setCurrent(settled.outcome.rollbackTo);
      if (error?.error === "newVersion") toastOutdatedPage(errorText);
      else toast.error(errorText(error ?? SAVE_FAILED), { id: TOAST_ID });
    }
  }

  return (
    <EditorPreferencesContext.Provider
      value={{ loaded: preferences, current, update }}
    >
      {children}
    </EditorPreferencesContext.Provider>
  );
}
