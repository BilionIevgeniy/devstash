import { z } from "zod";

import type { ErrorCode } from "@/i18n/error-codes";
import { isStorableText } from "@/lib/utils";

// The two texts of the features' schemas; `z.string` itself is a lint error
// there, so every new field makes the choice. Used by the forms in the browser
// too, so no server-only.

/**
 * Text that Postgres stores or compares. It refuses U+0000, which Postgres
 * cannot hold: past the schema the query throws, and a 500 where other input
 * gets an answer can tell a stranger something (whether an address has an
 * account). Refused, not removed: a text is never changed without a word.
 */
export function storedText(error?: ErrorCode) {
  return z
    .string(error)
    .refine(isStorableText, "textHasNul" satisfies ErrorCode);
}

/**
 * A name or a sentence that Postgres stores, trimmed and in one Unicode form
 * (NFC). "Übersicht" pasted from a Mac can hold the dots as a character of
 * their own: it looks the same, is not equal, and the search, which splits a
 * text at everything but letters and digits, found it as "U" and "bersicht".
 * Not for content, which is code and stays as it was typed.
 */
export function storedName(error?: ErrorCode) {
  return storedText(error).trim().normalize("NFC");
}

/**
 * Text that never reaches Postgres as it came: a password or token (hashed), a
 * vendor's input or output, a text whose own format has no room for U+0000, or
 * a value another step of the schema has checked.
 */
export function unstoredText(error?: ErrorCode) {
  return z.string(error);
}
