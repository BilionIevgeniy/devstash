import {
  TERMS_2026_11_18_DE,
  WITHDRAWAL_2026_11_18_DE,
} from "@/lib/legal/terms-archive/2026-11-18.de";
import {
  TERMS_2026_11_18_EN,
  WITHDRAWAL_2026_11_18_EN,
} from "@/lib/legal/terms-archive/2026-11-18.en";
import { TERMS_DE } from "@/lib/legal/terms.de";
import { TERMS_EN } from "@/lib/legal/terms.en";
import type { LegalLang, PlainLegalDocument } from "@/lib/legal/types";
import { WITHDRAWAL_DE } from "@/lib/legal/withdrawal.de";
import { WITHDRAWAL_EN } from "@/lib/legal/withdrawal.en";

/**
 * The version of the terms and the withdrawal information a customer accepts
 * at the order step. It is stored with the subscription (ADR 0032), so a change
 * of meaning gets a new version and the old texts move to `terms-archive/`
 * with their limits and prices written out; the operator's facts stay
 * placeholders, filled with those of the day a text is sent.
 */
export const TERMS_VERSION = "2026-12-31";

// The one version whose order step had the right of withdrawal given up, which
// a digital service does not allow (ADR 0042).
const WAIVER_VERSION = "2026-11-18";

/** The texts of the current version, in the order the page and the email show them. */
export const CONTRACT_TEXTS: Record<LegalLang, PlainLegalDocument[]> = {
  de: [TERMS_DE, WITHDRAWAL_DE],
  en: [TERMS_EN, WITHDRAWAL_EN],
};

// Every published version, so a confirmation always carries the text that was
// accepted. A retired version is added here from terms-archive/.
const CONTRACT_TEXTS_BY_VERSION: Record<
  string,
  Record<LegalLang, PlainLegalDocument[]>
> = {
  [TERMS_VERSION]: CONTRACT_TEXTS,
  [WAIVER_VERSION]: {
    de: [TERMS_2026_11_18_DE, WITHDRAWAL_2026_11_18_DE],
    en: [TERMS_2026_11_18_EN, WITHDRAWAL_2026_11_18_EN],
  },
};

/**
 * Whether an order of this version gave up the right of withdrawal, so that its
 * confirmation repeats what was agreed then and not what is asked now.
 */
export function waivesWithdrawal(version: string): boolean {
  return version === WAIVER_VERSION;
}

/** The texts of an accepted version; throws for a version never published. */
export function contractTextsFor(
  version: string,
  lang: LegalLang,
): PlainLegalDocument[] {
  const texts = CONTRACT_TEXTS_BY_VERSION[version];
  if (!texts) throw new Error(`No contract texts for version ${version}`);
  return texts[lang];
}
