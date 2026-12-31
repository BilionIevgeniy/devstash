// What an ICU message takes, for the tests of the messages: its arguments, each
// with its format and, for a `select` or `plural`, the names of its branches.
// A walk over the braces and no regex, since a branch is a message of its own
// ("image {das Bild}" is a word in braces, not an argument).

export interface IcuArgument {
  name: string;
  /** "" for a bare `{name}`, else "number", "plural", "select" … */
  format: string;
  branches: string[];
}

function closingBrace(text: string, start: number): number {
  let depth = 0;
  for (let i = start; i < text.length; i++) {
    if (text[i] === "{") depth++;
    if (text[i] === "}" && --depth === 0) return i;
  }
  throw new Error(`No closing brace in: ${text}`);
}

/** The texts in braces of one level, each with the text before it. */
function blocksOf(text: string): { before: string; inner: string }[] {
  const blocks = [];
  let from = 0;
  for (let i = text.indexOf("{"); i !== -1; i = text.indexOf("{", from)) {
    const end = closingBrace(text, i);
    blocks.push({ before: text.slice(from, i), inner: text.slice(i + 1, end) });
    from = end + 1;
  }
  return blocks;
}

export function icuArguments(message: string): IcuArgument[] {
  return blocksOf(message).flatMap(({ inner }) => {
    const [, name, format = "", rest = ""] =
      /^\s*(\w+)\s*(?:,\s*(\w+)\s*)?(?:,([\s\S]*))?$/.exec(inner) ?? [];
    if (name === undefined) throw new Error(`No argument in: {${inner}}`);
    const branches = blocksOf(rest);
    return [
      { name, format, branches: branches.map(({ before }) => before.trim()) },
      ...branches.flatMap((branch) => icuArguments(branch.inner)),
    ];
  });
}
