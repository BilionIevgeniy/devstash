import { describe, expect, it } from "vitest";

import { LOCALES } from "@/i18n/config";
import { messagesFor } from "@/i18n/messages";

import { icuArguments } from "../../test/icu-arguments";

type Tree = { [key: string]: string | Tree };

function messagesOf(tree: Tree, prefix = ""): [string, string][] {
  return Object.entries(tree).flatMap(([key, value]) =>
    typeof value === "string"
      ? [[`${prefix}${key}`, value] as [string, string]]
      : messagesOf(value, `${prefix}${key}.`),
  );
}

// next-intl (FormatJS) prints a bare `{max}` as it is ("100000"); `{max, number}`
// groups it for the locale ("100,000", "100.000"). So a bare argument is a text, and its name
// is on this list; an unknown one fails and has to be decided. Dates and prices
// come formatted from the component. `year` and `version` are numbers nobody
// groups ("© 2,026").
const TEXT_ARGUMENTS = new Set([
  "address",
  "date",
  "dateDe",
  "dateEn",
  "email",
  "error",
  "extensions",
  "label",
  "name",
  "price",
  "reason",
  "reference",
  "size",
  "tag",
  "title",
  "type",
  "version",
  "year",
]);

describe.each(LOCALES)("the arguments of the %s messages", (locale) => {
  it("are formatted as numbers unless they are known to be text", () => {
    const undecided = messagesOf(messagesFor(locale) as unknown as Tree)
      .flatMap(([key, message]) =>
        icuArguments(message).map((argument) => ({ key, ...argument })),
      )
      .filter(({ name, format }) => format === "" && !TEXT_ARGUMENTS.has(name))
      .map(({ key, name }) => `${key}: {${name}}`);

    expect(undecided).toEqual([]);
  });
});
