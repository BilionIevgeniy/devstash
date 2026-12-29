// Text that goes into the HTML of an email: auth's links and billing's
// contract confirmation share it. Both quotes, so a value stays in its
// attribute whichever of them the template uses.
export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

/** An email as its builders hand it to `sendEmail`. */
export interface BuiltEmail {
  subject: string;
  html: string;
  text: string;
}
