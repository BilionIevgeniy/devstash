import type { MetadataRoute } from "next";

import { homePath, LOCALES } from "@/i18n/config";
import { getSiteOrigin } from "@/lib/http/app-url";
import {
  CANCEL_CONTRACTS_PATH,
  IMPRINT_PATH,
  PRIVACY_PATH,
  TERMS_PATH,
  WITHDRAW_CONTRACT_PATH,
} from "@/lib/http/legal-paths";

// The legal pages, German and English on one URL each, and the pages to
// cancel (ADR 0032) and to withdraw (ADR 0042), public and indexed like them.
const LEGAL_PATHS = [
  IMPRINT_PATH,
  PRIVACY_PATH,
  TERMS_PATH,
  CANCEL_CONTRACTS_PATH,
  WITHDRAW_CONTRACT_PATH,
];

// The public pages only; everything behind sign-in is noindex. Built once at
// build time from the site's origin (getSiteOrigin), so it stays static.
export default function sitemap(): MetadataRoute.Sitemap {
  const origin = getSiteOrigin();
  const languages = Object.fromEntries(
    LOCALES.map((locale) => [locale, `${origin}${homePath(locale)}`]),
  );

  return [
    ...LOCALES.map((locale) => ({
      url: `${origin}${homePath(locale)}`,
      alternates: { languages },
    })),
    ...LEGAL_PATHS.map((path) => ({ url: `${origin}${path}` })),
  ];
}
