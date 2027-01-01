import { useTranslations } from "next-intl";
import { type MouseEvent, useId } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkBreaks from "remark-breaks";
import remarkGfm from "remark-gfm";

import { focusOnce } from "@/components/common/focus-once";

// remark-breaks keeps single newlines: notes and prompts were plain text
// before, and their line breaks must not collapse into one paragraph.
const REMARK_PLUGINS = [remarkGfm, remarkBreaks];

// Moves the focus, which scrolls too, without the hash of the link: a hash
// pushes a history entry the router does not know, and the item drawer closes
// with Back (SkipLink). The id is as encoded as the hash, so it is not decoded.
function followFootnote(event: MouseEvent<HTMLAnchorElement>) {
  if (event.metaKey || event.ctrlKey || event.shiftKey) return;
  const id = event.currentTarget.getAttribute("href")?.slice(1);
  const target = id ? document.getElementById(id) : null;
  if (!target) return;
  event.preventDefault();
  focusOnce(target);
}

// Raw HTML stays off and urlTransform keeps its default, which strips
// javascript: and other unsafe URLs before href reaches this override.
// The two links of a footnote lead to each other in this preview: they keep
// their id and name, and open no tab.
const LINK: Components["a"] = ({ node, href, title, children, ...props }) => {
  const isFootnote =
    node?.properties.dataFootnoteRef !== undefined ||
    node?.properties.dataFootnoteBackref !== undefined;
  if (isFootnote) {
    return (
      <a href={href} {...props} onClick={followFootnote}>
        {children}
      </a>
    );
  }
  return (
    <a href={href} title={title} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  );
};

// The checkbox of a task list: read-only, so its state is its whole meaning.
function TaskCheckbox({ checked }: { checked: boolean }) {
  const t = useTranslations("editor");
  return (
    <input
      type="checkbox"
      checked={checked}
      disabled
      readOnly
      aria-label={t(checked ? "taskDone" : "taskOpen")}
    />
  );
}

// No image loads, its alt text stands in. An image URL sends data out the
// moment it renders, without a click, so the Content-Security-Policy allows
// images from this app, R2 and GitHub avatars only (ADR 0036): an image of
// another host would show as broken. That holds for an AI answer and for the
// user's own note alike.
const COMPONENTS: Components = {
  a: LINK,
  input: ({ checked }) => <TaskCheckbox checked={checked ?? false} />,
  // A long line scrolls sideways, so the keyboard has to reach it.
  pre: ({ children }) => <pre tabIndex={0}>{children}</pre>,
  img: ({ alt }) => (alt ? <span>{alt}</span> : null),
};

export interface MarkdownPreviewProps {
  value: string;
}

export function MarkdownPreview({ value }: MarkdownPreviewProps) {
  const t = useTranslations("editor");
  // Two previews on one page must not share the ids of their footnotes. The
  // package gives the heading one fixed id, which no option changes: a second
  // preview's references are described by the same word of the first.
  const footnotePrefix = `${useId()}-`;
  return (
    <div className="markdown-preview">
      <ReactMarkdown
        remarkPlugins={REMARK_PLUGINS}
        remarkRehypeOptions={{
          clobberPrefix: footnotePrefix,
          footnoteLabel: t("footnotes"),
          footnoteBackLabel: (index, repeat) =>
            repeat > 1
              ? t("footnoteBackRepeat", { number: index + 1, repeat })
              : t("footnoteBack", { number: index + 1 }),
        }}
        components={COMPONENTS}
      >
        {value}
      </ReactMarkdown>
    </div>
  );
}
