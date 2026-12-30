"use client";

import { useEffect, useEffectEvent, useRef } from "react";

import {
  ShowMore,
  type ShowMoreProps,
} from "@/components/common/lists/ShowMore";

// Starts the next page this far before the end of the list comes into view in
// the element that scrolls it.
const SENTINEL_MARGIN = "400px";

type LoadMoreProps = Omit<ShowMoreProps, "label">;

// The end of an endless list: a sentinel that asks for the next page when it
// comes near the edge of <main>, and the Load more button for the keyboard,
// screen readers and a browser that scrolls no further. A failed load waits
// for Try again.
export function LoadMore(props: LoadMoreProps) {
  const { hasMore, isLoading, failed, onLoad } = props;
  const sentinelRef = useRef<HTMLDivElement>(null);
  const canLoad = hasMore && !isLoading && !failed;
  const loadNextPage = useEffectEvent(onLoad);

  // One observer per page. A new observer always reports where the sentinel is
  // now, with the new rows laid out, so a page that did not push it away is
  // followed by the next one, and what was true before the rows does not count.
  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel || !canLoad) return;
    // The app shell scrolls its <main>, not the window. With the window as the
    // root, <main> clips the sentinel and the margin has no effect.
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.at(-1)?.isIntersecting) loadNextPage();
      },
      { root: sentinel.closest("main"), rootMargin: SENTINEL_MARGIN },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [canLoad]);

  return (
    <>
      <div ref={sentinelRef} aria-hidden />
      <ShowMore label="loadMore" {...props} />
    </>
  );
}
