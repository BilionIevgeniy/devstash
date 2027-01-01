"use client";

import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useRef } from "react";

import { languageChanges, onLanguageChange } from "./locale-channel";

// In the layouts whose language is the request's, (app) and (auth). Such a
// layout stays mounted while the pages below it change, and keeps its messages:
// after a choice made elsewhere the next page came in the new language inside
// the old one. A refresh brings the layout too and keeps what is typed. The
// static homepages need none: their language is their URL.
//
// It asks the server after every change and compares no language: what this tab
// shows, or what another one chose, may not be what the cookie says. A layout
// that was hidden follows on its return, and one that mounts after a change in
// this document asks once, since nothing here can tell which cookie its render
// saw. Two changes are two refreshes: the first may have left before the second
// cookie was written.
export function LocaleSync() {
  const router = useRouter();
  const followed = useRef(0);

  const follow = useEffectEvent(() => {
    const changes = languageChanges();
    if (changes === followed.current) return;
    followed.current = changes;
    router.refresh();
  });

  useEffect(() => {
    follow();
    return onLanguageChange(() => follow());
  }, []);

  return null;
}
