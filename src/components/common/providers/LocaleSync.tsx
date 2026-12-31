"use client";

import { useRouter } from "next/navigation";
import { useLocale } from "next-intl";
import { useEffect, useEffectEvent } from "react";

import { chosenLocale, onLocaleAnnounced } from "./locale-channel";

// In the layouts whose language is the request's, (app) and (auth). Such a
// layout stays mounted while the pages below it change, and keeps its messages:
// after a choice made elsewhere the next page came in the new language inside
// the old one. A refresh brings the layout too and keeps what is typed. The
// static homepages need none: their language is their URL.
//
// Compared when the language changes as well (a second choice can arrive
// while the refresh of the first runs) and when a hidden layout comes back. A
// browser without the cookie keeps its language, so nothing asks in a circle.
export function LocaleSync() {
  const router = useRouter();
  const locale = useLocale();

  const follow = useEffectEvent(() => {
    const chosen = chosenLocale();
    if (chosen !== undefined && chosen !== locale) router.refresh();
  });
  // A page of the back-forward cache may have missed the message, and the
  // cookie cannot be read here, so it asks once.
  const returned = useEffectEvent((event: PageTransitionEvent) => {
    if (event.persisted) router.refresh();
  });

  useEffect(() => follow(), [locale]);

  useEffect(() => {
    const onPageShow = (event: PageTransitionEvent) => returned(event);
    const stop = onLocaleAnnounced(() => follow());
    window.addEventListener("pageshow", onPageShow);
    return () => {
      stop();
      window.removeEventListener("pageshow", onPageShow);
    };
  }, []);

  return null;
}
