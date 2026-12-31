import { escapeHtml, type BuiltEmail } from "@/lib/html";

// A confirmation as a heading and lines of text: the cancellation's and the
// withdrawal's.
export function linesEmail(
  subject: string,
  heading: string,
  lines: string[],
): BuiltEmail {
  const html = `<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#111827">
  <h1 style="font-size:20px;margin:0 0 16px">${escapeHtml(heading)}</h1>
  ${lines.map((line) => `<p style="margin:0 0 8px;line-height:1.5">${escapeHtml(line)}</p>`).join("\n  ")}
</div>`;

  return { subject, html, text: lines.join("\n\n") };
}
