"use client";

import { useTranslations } from "next-intl";

import { inTitleTemplate } from "@/app/title-template";

/** A page whose title is known, or what kind of thing loads when it is not. */
type LoadingTitleMessage =
  | "pages.dashboard.title"
  | "pages.favorites.title"
  | "pages.pinned.title"
  | "pages.collections.title"
  | "pages.profile.title"
  | "pages.settings.title"
  | "pages.lockedFiles.title"
  | "billing.upgradePage.title"
  | "account.confirmTitle"
  | "pages.loadingTitle.collection"
  | "pages.loadingTitle.item"
  | "pages.loadingTitle.items";

type LoadingTitleProps =
  | { message: LoadingTitleMessage; name?: never }
  /** A name the loading state has worded itself: a system type. */
  | { name: string; message?: never };

// The document's title while a page loads, in every loading.tsx of the app. The
// page's own title comes with its data, and until then the title would be
// empty: Next's route announcer then speaks the first h1 of the document, which
// is the hidden page the user left, and does not speak again when the title
// comes. React puts the <title> into the head and takes it away with the
// loading state. A client component, like PageHeader: a loading state reads no
// request.
export function LoadingTitle({ message, name }: LoadingTitleProps) {
  const t = useTranslations();
  return <title>{inTitleTemplate(message ? t(message) : name)}</title>;
}
