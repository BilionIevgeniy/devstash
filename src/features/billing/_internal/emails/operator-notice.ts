import { escapeHtml, type BuiltEmail } from "@/lib/html";

/** What the operator is told: a declaration they act on, or a failure to finish one. */
export interface OperatorNotice {
  subject: string;
  facts: Record<string, string>;
}

// A plain notice to the operator's own address, in English: it is internal,
// and carries the facts a person needs to finish the case by hand.
export function buildOperatorNotice({
  subject,
  facts,
}: OperatorNotice): BuiltEmail {
  const text = Object.entries(facts)
    .map(([key, value]) => `${key}: ${value}`)
    .join("\n");
  return {
    subject: `DevStash: ${subject}`,
    html: `<pre style="font-family:monospace;white-space:pre-wrap">${escapeHtml(text)}</pre>`,
    text,
  };
}
