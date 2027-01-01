import {
  type MessageFormatElement,
  parse,
  TYPE,
} from "@formatjs/icu-messageformat-parser";

// What an ICU message takes, for the tests of the messages: its arguments, each
// with its format and, for a `select` or `plural`, the names of its branches,
// and its tags. Read with the parser next-intl formats with, pinned to the
// version it brings, so the tests see a message as the app does: quotes, and a
// branch that is a message of its own.

export interface IcuArgument {
  name: string;
  /** "" for a bare `{name}`, "tag" for `<name>`, else the format. */
  format: "" | "number" | "date" | "time" | "plural" | "select" | "tag";
  branches: string[];
}

function argumentsOf(element: MessageFormatElement): IcuArgument[] {
  const named = (format: IcuArgument["format"], branches: string[] = []) => ({
    name: "value" in element ? element.value : "",
    format,
    branches,
  });
  switch (element.type) {
    case TYPE.literal:
    case TYPE.pound:
      return [];
    case TYPE.argument:
      return [named("")];
    case TYPE.number:
      return [named("number")];
    case TYPE.date:
      return [named("date")];
    case TYPE.time:
      return [named("time")];
    case TYPE.tag:
      return [named("tag"), ...element.children.flatMap(argumentsOf)];
    case TYPE.select:
    case TYPE.plural:
      return [
        named(
          element.type === TYPE.select ? "select" : "plural",
          Object.keys(element.options),
        ),
        ...Object.values(element.options).flatMap(({ value }) =>
          value.flatMap(argumentsOf),
        ),
      ];
  }
}

export function icuArguments(message: string): IcuArgument[] {
  return parse(message).flatMap(argumentsOf);
}
