import type { ReactNode } from "react";

/**
 * MarkdownText — tiny, safe Markdown renderer for product descriptions.
 *
 * Renders headings (#..######), bold (**…** / __…__), italic (*…* / _…_),
 * inline code (`…`), links ([text](https://…)), bullet/numbered lists and
 * paragraphs as real React elements. Raw HTML in the source is never
 * injected (no dangerouslySetInnerHTML), so stored descriptions cannot
 * produce XSS; link hrefs are restricted to http(s), mailto:, tel: and
 * site-relative paths.
 */

const INLINE_PATTERN =
  /(\*\*[^*]+\*\*|__[^_]+__|\*[^*\n]+\*|_[^_\n]+_|`[^`\n]+`|\[[^\]]+\]\([^)\s]+\))/g;

function safeHref(raw: string): string | null {
  const href = raw.trim();
  if (/^(https?:\/\/|mailto:|tel:)/i.test(href)) return href;
  if (href.startsWith("/") && !href.startsWith("//")) return href;
  return null;
}

function renderInline(text: string, keyPrefix: string): ReactNode[] {
  return text.split(INLINE_PATTERN).map((part, index) => {
    const key = `${keyPrefix}-${index}`;
    if (!part) return null;
    if (
      (part.startsWith("**") && part.endsWith("**")) ||
      (part.startsWith("__") && part.endsWith("__"))
    ) {
      return (
        <strong key={key} className="font-semibold text-neutral-100">
          {renderInline(part.slice(2, -2), key)}
        </strong>
      );
    }
    if (
      (part.startsWith("*") && part.endsWith("*")) ||
      (part.startsWith("_") && part.endsWith("_"))
    ) {
      return <em key={key}>{renderInline(part.slice(1, -1), key)}</em>;
    }
    if (part.startsWith("`") && part.endsWith("`")) {
      return (
        <code
          key={key}
          dir="ltr"
          className="rounded bg-neutral-800 px-1 py-0.5 font-mono text-[0.85em] text-yellow-300"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    const link = part.match(/^\[([^\]]+)\]\(([^)\s]+)\)$/);
    if (link) {
      const href = safeHref(link[2]);
      if (href) {
        const external = /^https?:\/\//i.test(href);
        return (
          <a
            key={key}
            href={href}
            {...(external
              ? { target: "_blank", rel: "noopener noreferrer" }
              : {})}
            className="text-yellow-400 underline-offset-2 hover:underline"
          >
            {renderInline(link[1], key)}
          </a>
        );
      }
      return <span key={key}>{link[1]}</span>;
    }
    return <span key={key}>{part}</span>;
  });
}

const HEADING_CLASSES: Record<number, string> = {
  1: "text-xl font-bold text-neutral-50 mt-5 mb-2 first:mt-0",
  2: "text-lg font-bold text-neutral-50 mt-5 mb-2 first:mt-0",
  3: "text-base font-bold text-neutral-100 mt-4 mb-1.5 first:mt-0",
  4: "text-sm font-bold text-neutral-100 mt-4 mb-1.5 first:mt-0",
  5: "text-sm font-semibold text-neutral-200 mt-3 mb-1 first:mt-0",
  6: "text-sm font-semibold text-neutral-200 mt-3 mb-1 first:mt-0",
};

export default function MarkdownText({ text }: { text: string }) {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  const blocks: ReactNode[] = [];
  let paragraph: string[] = [];
  let listItems: string[] = [];
  let listOrdered = false;

  const flushParagraph = () => {
    if (paragraph.length === 0) return;
    const key = `p-${blocks.length}`;
    blocks.push(
      <p key={key} className="mb-3 last:mb-0">
        {paragraph.map((line, index) => (
          <span key={`${key}-${index}`}>
            {index > 0 && <br />}
            {renderInline(line, `${key}-${index}`)}
          </span>
        ))}
      </p>,
    );
    paragraph = [];
  };

  const flushList = () => {
    if (listItems.length === 0) return;
    const key = `list-${blocks.length}`;
    const items = listItems.map((item, index) => (
      <li key={`${key}-${index}`}>{renderInline(item, `${key}-${index}`)}</li>
    ));
    blocks.push(
      listOrdered ? (
        <ol key={key} className="mb-3 list-decimal space-y-1 ps-5 last:mb-0">
          {items}
        </ol>
      ) : (
        <ul key={key} className="mb-3 list-disc space-y-1 ps-5 last:mb-0">
          {items}
        </ul>
      ),
    );
    listItems = [];
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      flushParagraph();
      flushList();
      continue;
    }
    const heading = line.match(/^(#{1,6})\s+(.+)$/);
    if (heading) {
      flushParagraph();
      flushList();
      const level = heading[1].length;
      const Tag = `h${level}` as "h1" | "h2" | "h3" | "h4" | "h5" | "h6";
      blocks.push(
        <Tag key={`h-${blocks.length}`} className={HEADING_CLASSES[level]}>
          {renderInline(heading[2].replace(/\s+#+\s*$/, ""), `h-${blocks.length}`)}
        </Tag>,
      );
      continue;
    }
    const bullet = line.match(/^[-*+]\s+(.+)$/);
    const numbered = line.match(/^\d+[.)]\s+(.+)$/);
    if (bullet || numbered) {
      flushParagraph();
      const ordered = Boolean(numbered);
      if (listItems.length > 0 && ordered !== listOrdered) flushList();
      listOrdered = ordered;
      listItems.push((bullet ?? numbered)![1]);
      continue;
    }
    flushList();
    paragraph.push(line.replace(/^>\s?/, ""));
  }
  flushParagraph();
  flushList();

  return <div>{blocks}</div>;
}
