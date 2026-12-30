"use client";

import { Loader2Icon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export interface ShowMoreProps {
  /** The words of the button: "Load more" under a list, "Show more" in a group. */
  label: "loadMore" | "showMore";
  /** The rows the list shows now; new ones are announced and may take the focus. */
  rowCount: number;
  hasMore: boolean;
  /** The list is busy: a next page, or a refetch of the loaded ones. */
  isLoading: boolean;
  /** The pages loaded; only the rows of a new one are announced. */
  pageCount: number;
  failed: boolean;
  onLoad: () => void;
  /**
   * Gives the focus to the row at this index, once a load the button asked for
   * has ended. -1, the place before the first row, when the button left with
   * the focus and no row is loaded.
   */
  onFocusRow: (index: number) => void;
}

// What the live region says after a load, and the row count it belongs to. The
// count is the key of the text's element: the same words again ("30 more items
// loaded") are then a new node, or the region would not change and nothing would
// be spoken. Rows no next page brought (Undo, a refetch) are not announced.
function useLoadAnnouncement(rowCount: number, pageCount: number) {
  const t = useTranslations("common.list");
  const [seen, setSeen] = useState({ rowCount, pageCount });
  const [announcement, setAnnouncement] = useState({ key: rowCount, text: "" });

  if (rowCount !== seen.rowCount || pageCount !== seen.pageCount) {
    setSeen({ rowCount, pageCount });
    if (pageCount > seen.pageCount && rowCount > seen.rowCount) {
      const text = t("loaded", { count: rowCount - seen.rowCount });
      setAnnouncement({ key: rowCount, text });
    }
  }
  return announcement;
}

type LoadFocusProps = Pick<
  ShowMoreProps,
  "rowCount" | "hasMore" | "isLoading" | "failed" | "onFocusRow"
>;

// The first new row takes the focus after a load the button asked for, and
// after one the scroll asked for when it takes the focused button away. If that
// load brought no new row (on screen already, or removed elsewhere), the last
// row takes it.
function useLoadFocus({
  rowCount,
  hasMore,
  isLoading,
  failed,
  onFocusRow,
}: LoadFocusProps) {
  // The row count when the button asked.
  const askedAtRef = useRef<number | null>(null);
  const loadedFromRef = useRef(rowCount);
  const hasFocusRef = useRef(false);

  useEffect(() => {
    if (isLoading) {
      loadedFromRef.current = rowCount;
      return;
    }
    // A removed button reports no blur.
    const lostFocus = hasFocusRef.current && !hasMore && !failed;
    const from =
      askedAtRef.current ?? (lostFocus ? loadedFromRef.current : null);
    askedAtRef.current = null;
    if (lostFocus) hasFocusRef.current = false;
    if (from !== null && rowCount > from) onFocusRow(from);
    else if (lostFocus && document.activeElement === document.body) {
      onFocusRow(rowCount - 1);
    }
  }, [rowCount, isLoading, hasMore, failed, onFocusRow]);

  return {
    markAsked: () => {
      askedAtRef.current = rowCount;
    },
    focusProps: {
      onFocus: () => {
        hasFocusRef.current = true;
      },
      onBlur: () => {
        hasFocusRef.current = false;
      },
    },
  };
}

// The button that asks a list for its next page, with its pending and failed
// states, and a live region that says how many rows came. It stays mounted
// after the last page, so the focus move and the announcement still happen.
export function ShowMore({
  label,
  rowCount,
  hasMore,
  isLoading,
  pageCount,
  failed,
  onLoad,
  onFocusRow,
}: ShowMoreProps) {
  const t = useTranslations("common.list");
  // The space of the button stays once there was one, so the last page does not
  // move what is below; a list that never had more reserves none.
  const [hadMore, setHadMore] = useState(hasMore);
  if (hasMore && !hadMore) setHadMore(true);
  const announcement = useLoadAnnouncement(rowCount, pageCount);
  const { markAsked, focusProps } = useLoadFocus({
    rowCount,
    hasMore,
    isLoading,
    failed,
    onFocusRow,
  });
  function ask() {
    markAsked();
    onLoad();
  }

  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center gap-1",
        (hadMore || failed) && "min-h-9 py-2",
      )}
    >
      {failed && !isLoading && (
        <p role="alert" className="text-sm text-muted-foreground">
          {t("loadFailed")}
        </p>
      )}
      {(hasMore || failed) && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          pending={isLoading}
          onClick={ask}
          {...focusProps}
        >
          {isLoading && <Loader2Icon className="animate-spin" />}
          {isLoading ? t("loading") : failed ? t("retry") : t(label)}
        </Button>
      )}
      <p role="status" className="sr-only">
        <span key={announcement.key}>{announcement.text}</span>
      </p>
    </div>
  );
}
