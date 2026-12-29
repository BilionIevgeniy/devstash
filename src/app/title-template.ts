const BRAND = "DevStash";

// The template of the app's and the auth pages' titles. In a file with no
// imports: the loading states read it in the browser, page-title.ts on the
// server.
export const TITLE_TEMPLATE = {
  default: BRAND,
  template: `%s | ${BRAND}`,
};

/** A name as the template shows it: "Snippets | DevStash". */
export function inTitleTemplate(name: string): string {
  // A function, so a "$&" in a name stays as it is.
  return TITLE_TEMPLATE.template.replace("%s", () => name);
}
