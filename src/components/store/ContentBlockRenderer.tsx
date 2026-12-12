/**
 * ContentBlockRenderer — Renders structured JSON blocks produced by
 * ContentBlockEditor (`heading`, `paragraph`, `image`, `list`, `button`,
 * `table`) in crisp Persian RTL Black & Yellow typography.
 *
 * SERVER-SAFE on purpose: this module must NOT declare `"use client"`.
 * `parseContentBlocks()` is called from the server pages `/blog/[slug]` and
 * `/pages/[slug]`, and invoking an export of a client module from the server
 * throws at request time (HTTP 500, surfaced client-side as React #441).
 * The file contains only static JSX and pure functions — no hooks, event
 * handlers or browser APIs — so it renders identically as a Server
 * Component, while client components may still import it (shared code).
 *
 * Blocks are stored as a JSON array in the `content` field of Page / Article
 * models (`unknown` from the DB). Use `parseContentBlocks(value)` to safely
 * normalize the raw JSON before rendering.
 */
import Link from "next/link";
import type { ReactNode } from "react";

import { mediaUrl } from "@/lib/media";

export interface ContentBlock {
  id: string;
  type: "heading" | "paragraph" | "image" | "list" | "button" | "table";
  data: Record<string, unknown>;
}

const BLOCK_TYPES = new Set<ContentBlock["type"]>([
  "heading",
  "paragraph",
  "image",
  "list",
  "button",
  "table",
]);

/**
 * Safely normalizes a raw `content` JSON value into `ContentBlock[]`.
 * Returns `[]` for anything that isn't a block array (never throws).
 */
export function parseContentBlocks(value: unknown): ContentBlock[] {
  if (!Array.isArray(value)) return [];

  const blocks: ContentBlock[] = [];
  for (const [index, item] of value.entries()) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const candidate = item as Record<string, unknown>;
    const type = candidate.type;
    if (typeof type !== "string" || !BLOCK_TYPES.has(type as ContentBlock["type"])) {
      continue;
    }
    const data =
      candidate.data && typeof candidate.data === "object" && !Array.isArray(candidate.data)
        ? (candidate.data as Record<string, unknown>)
        : {};
    blocks.push({
      id: typeof candidate.id === "string" ? candidate.id : `block-${index}`,
      type: type as ContentBlock["type"],
      data,
    });
  }
  return blocks;
}

interface ContentBlockRendererProps {
  blocks: ContentBlock[];
}

const HEADING_LEVEL_STYLES: Record<string, string> = {
  1: "text-3xl md:text-4xl font-bold text-neutral-50 mb-4 leading-tight",
  2: "text-2xl md:text-3xl font-bold text-neutral-50 mb-3 leading-tight",
  3: "text-xl md:text-2xl font-bold text-neutral-400 mb-2 leading-tight",
};

export default function ContentBlockRenderer({
  blocks,
}: ContentBlockRendererProps) {
  if (!blocks || blocks.length === 0) return null;

  return (
    <div className="space-y-8 text-neutral-400">
      {blocks.map((block) => (
        <div key={block.id} className="mb-6 last:mb-0">
          {renderBlock(block)}
        </div>
      ))}
    </div>
  );
}

function renderBlock(block: ContentBlock): ReactNode {
  switch (block.type) {
    case "heading":
      return renderHeading(block);
    case "paragraph":
      return renderParagraph(block);
    case "image":
      return renderImage(block);
    case "list":
      return renderList(block);
    case "button":
      return renderButton(block);
    case "table":
      return renderTable(block);
    default:
      return null;
  }
}

function renderHeading(block: ContentBlock): ReactNode {
  const level = typeof block.data.level === "number" ? block.data.level : 2;
  const text = String(block.data.text ?? "");
  const className =
    HEADING_LEVEL_STYLES[String(level)] ?? HEADING_LEVEL_STYLES[2];

  if (level === 1) return <h1 className={className}>{text}</h1>;
  if (level === 3) return <h3 className={className}>{text}</h3>;
  return <h2 className={className}>{text}</h2>;
}

function renderParagraph(block: ContentBlock): ReactNode {
  const text = String(block.data.text ?? "");

  if (!text.trim()) return null;

  return (
    <p className="text-neutral-300 text-sm md:text-base leading-relaxed whitespace-pre-line">
      {text}
    </p>
  );
}

function renderImage(block: ContentBlock): ReactNode {
  const fileId =
    typeof block.data.fileId === "string" && block.data.fileId
      ? block.data.fileId
      : null;
  const alt = String(block.data.alt ?? "");
  const caption = String(block.data.caption ?? "");

  if (!fileId) return null;

  return (
    <figure className="relative w-full h-[300px] md:h-[400px] rounded-xl border border-neutral-800 bg-neutral-800 overflow-hidden">
      <img
        src={mediaUrl(fileId)}
        alt={alt}
        className="w-full h-full object-cover"
        loading="lazy"
      />
      {caption && (
        <figcaption className="absolute bottom-0 inset-x-0 p-3 bg-black/60 backdrop-blur-sm text-xs text-neutral-300 text-right">
          {caption}
        </figcaption>
      )}
    </figure>
  );
}

function renderList(block: ContentBlock): ReactNode {
  const style = block.data.style === "numbered" ? "numbered" : "bullet";
  const items = Array.isArray(block.data.items)
    ? (block.data.items as unknown[]).map((item) => String(item))
    : [];

  if (items.length === 0) return null;

  const listClassName = [
    style === "numbered" ? "list-decimal" : "list-disc",
    "marker:text-yellow-400 text-neutral-300 text-sm md:text-base leading-relaxed space-y-1 pr-5",
  ].join(" ");

  if (style === "numbered") {
    return (
      <ol className={listClassName}>
        {items.map((item, idx) => (
          <li key={idx}>{item}</li>
        ))}
      </ol>
    );
  }

  return (
    <ul className={listClassName}>
      {items.map((item, idx) => (
        <li key={idx}>{item}</li>
      ))}
    </ul>
  );
}

const BUTTON_VARIANTS: Record<string, string> = {
  primary: "bg-yellow-400 hover:bg-yellow-500 text-neutral-950",
  secondary:
    "bg-neutral-800 hover:bg-neutral-700 text-neutral-300 border border-neutral-700",
  outline:
    "bg-transparent border border-neutral-600 text-neutral-300 hover:border-yellow-400 hover:text-yellow-400",
};

function renderButton(block: ContentBlock): ReactNode {
  const label = String(block.data.label ?? "");
  const href = String(block.data.href ?? "");
  const variant =
    typeof block.data.variant === "string" ? block.data.variant : "primary";

  if (!label.trim()) return null;

  return (
    <Link
      href={href || "#"}
      className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold transition-colors ${
        BUTTON_VARIANTS[variant] ?? BUTTON_VARIANTS.primary
      }`}
    >
      {label}
    </Link>
  );
}

function renderTable(block: ContentBlock): ReactNode {
  const headers = Array.isArray(block.data.headers)
    ? (block.data.headers as unknown[]).map((h) => String(h))
    : [];
  const rows = Array.isArray(block.data.rows)
    ? (block.data.rows as unknown[]).map((row) =>
        Array.isArray(row) ? (row as unknown[]).map((cell) => String(cell)) : [],
      )
    : [];

  if (headers.length === 0 && rows.length === 0) return null;

  return (
    <div className="overflow-x-auto rounded-xl border border-neutral-800">
      <table className="w-full text-sm">
        <thead className="bg-neutral-800/50">
          <tr>
            {headers.map((header, idx) => (
              <th
                key={idx}
                className="p-3 text-right text-neutral-300 font-semibold text-sm"
              >
                {header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-neutral-800/50">
          {rows.map((row, rowIdx) => (
            <tr key={rowIdx} className="hover:bg-neutral-800/30">
              {row.map((cell, colIdx) => (
                <td key={colIdx} className="p-3 text-neutral-400 text-sm">
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
