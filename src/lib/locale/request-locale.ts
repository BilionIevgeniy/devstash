import "server-only";

import { getLocale } from "next-intl/server";

import { DEFAULT_LOCALE, isLocale, type Locale } from "@/i18n/config";

/** The locale of the request as our own type, for a service that takes one. */
export async function requestLocale(): Promise<Locale> {
  const locale = await getLocale();
  return isLocale(locale) ? locale : DEFAULT_LOCALE;
}
