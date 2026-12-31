export { cn } from "cn";

// Names in the order a person reads them, case and accents aside. An explicit
// locale: the order must not depend on where the code runs.
export function compareNames(a: string, b: string): number {
  return a.localeCompare(b, "en", { sensitivity: "base" });
}

// The first character of a text, whole: `text[0]` of an emoji is half of it,
// which the server writes as U+FFFD and the browser does not, so hydration
// fails. By code point, not by grapheme: Intl.Segmenter follows the Unicode
// version of the runtime, and Node and the browser may differ.
export function firstCharacter(text: string): string {
  const [first = ""] = text;
  return first;
}

function isHighSurrogate(code: number): boolean {
  return code >= 0xd800 && code <= 0xdbff;
}

// Cuts to at most `max` UTF-16 units, the unit of a schema's `.max()`, without
// splitting an emoji or another character outside the basic plane in half.
export function truncateText(text: string, max: number): string {
  if (text.length <= max) return text;
  const end = isHighSurrogate(text.charCodeAt(max - 1)) ? max - 1 : max;
  return text.slice(0, end);
}

export function getInitials(name: string): string {
  return name
    .split(" ")
    .map(firstCharacter)
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

// Postgres text cannot hold U+0000: a query with one throws. Here and not in
// stored-text.ts, since domain files import only this file of lib.
export function isStorableText(text: string): boolean {
  return !text.includes("\u0000");
}
