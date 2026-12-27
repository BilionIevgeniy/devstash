import dynamic from "next/dynamic";

import { recoverable } from "@/components/common/lazy/recoverable";
import { Skeleton } from "@/components/ui/skeleton";
import { PreviewRecovery } from "@/features/editor/_internal/components/PreviewRecovery";

// The Markdown preview, loaded on its own: the forms and the drawer are on
// most pages, and the parser (~60 KB gzip) is fetched only when a preview
// first renders. A chunk that fails leaves the source in its place.
export const LazyMarkdownPreview = dynamic(
  recoverable(
    "markdownPreview",
    () =>
      import("@/features/editor/_internal/components/MarkdownPreview").then(
        (mod) => mod.MarkdownPreview,
      ),
    PreviewRecovery,
  ),
  { loading: () => <Skeleton className="h-16 w-full" /> },
);
