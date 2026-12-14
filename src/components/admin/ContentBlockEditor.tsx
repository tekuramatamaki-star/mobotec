"use client";

/**
 * Persian Block Content Editor
 *
 * A clean, reusable block editor for structured content (no fragile WYSIWYG).
 * Stores content as JSON array of blocks — safe for DB, SSR, and client boundaries.
 *
 * Supported blocks:
 * - heading (H2, H3)
 * - paragraph
 * - image (via MediaPickerModal)
 * - list (bullet/numbered)
 * - quote (block quote / callout note box)
 * - button (link with label/style)
 * - table (simple markdown-style grid)
 * - video (direct HTML5 media URL: mp4/webm)
 */
import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlignLeft,
  Image as ImageIcon,
  List,
  MousePointer2,
  Table,
  Trash2,
  Plus,
  ChevronUp,
  ChevronDown,
  Heading1,
  Video,
  Quote,
} from "lucide-react";

import { MediaPickerModal } from "./MediaPickerModal";
import { mediaUrl } from "@/lib/media";

import type { ContentBlock, ContentBlockType } from "@/services/db/content";

// ---------------------------------------------------------------------------
// Block type definitions & default data factories
// ---------------------------------------------------------------------------

interface BlockTypeMeta {
  type: ContentBlockType;
  /** Short label used in the block header bar. */
  label: string;
  /** Friendlier label used in the «افزودن بلوک» menu. */
  menuLabel?: string;
  icon: React.ReactNode;
}

const BLOCK_TYPES: BlockTypeMeta[] = [
  { type: "paragraph", label: "متن", menuLabel: "متن (پاراگراف)", icon: <AlignLeft size={18} /> },
  { type: "heading", label: "تیتر", menuLabel: "تیتر (عنوان)", icon: <Heading1 size={18} /> },
  { type: "image", label: "تصویر", icon: <ImageIcon size={18} /> },
  { type: "list", label: "لیست", icon: <List size={18} /> },
  { type: "quote", label: "نقل‌قول", menuLabel: "نقل‌قول / کادر نکته", icon: <Quote size={18} /> },
  { type: "video", label: "ویدیو (HTML5)", icon: <Video size={18} /> },
  { type: "button", label: "دکمه/لینک", icon: <MousePointer2 size={18} /> },
  { type: "table", label: "جدول", icon: <Table size={18} /> },
];

function createBlock(type: ContentBlockType): ContentBlock {
  const id = `block-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  switch (type) {
    case "heading":
      return { id, type, data: { level: 2, text: "" } };
    case "paragraph":
      return { id, type, data: { text: "" } };
    case "image":
      return { id, type, data: { fileId: null, storageProvider: "telegram", alt: "", caption: "" } };
    case "list":
      return { id, type, data: { style: "bullet", items: [""] } };
    case "button":
      return { id, type, data: { label: "", href: "", variant: "primary" } };
    case "table":
      return {
        id,
        type,
        data: { headers: ["", ""], rows: [["", ""], ["", ""]] },
      };
    case "video":
      return { id, type, data: { src: "", poster: "", caption: "" } };
    case "quote":
      return { id, type, data: { style: "quote", text: "", cite: "" } };
  }
}

// ---------------------------------------------------------------------------
// Individual Block Components
// ---------------------------------------------------------------------------

function HeadingBlock({
  block,
  onChange,
}: {
  block: ContentBlock;
  onChange: (data: Record<string, unknown>) => void;
}) {
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <span className="text-xs text-neutral-500 shrink-0">سطح تیتر:</span>
        <select
          value={String(block.data.level ?? 2)}
          onChange={(e) => onChange({ ...block.data, level: parseInt(e.target.value, 10) })}
          className="bg-neutral-900 border border-neutral-700 rounded px-2 py-1 text-sm text-neutral-100 w-20 focus:outline-none focus:border-yellow-400"
        >
          <option value="2">H2</option>
          <option value="3">H3</option>
        </select>
      </div>
      <textarea
        value={String(block.data.text ?? "")}
        onChange={(e) => onChange({ ...block.data, text: e.target.value })}
        placeholder="متن تیتر را وارد کنید..."
        className="w-full min-h-[64px] resize-y bg-neutral-900 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400"
        dir="rtl"
      />
    </div>
  );
}

function ParagraphBlock({
  block,
  onChange,
}: {
  block: ContentBlock;
  onChange: (data: Record<string, unknown>) => void;
}) {
  return (
    <textarea
      value={String(block.data.text ?? "")}
      onChange={(e) => onChange({ ...block.data, text: e.target.value })}
      placeholder="متن پاراگراف را وارد کنید..."
      className="min-h-[120px] w-full resize-y bg-neutral-900 border border-neutral-700 rounded-lg px-3 py-2.5 text-sm leading-relaxed text-neutral-100 focus:outline-none focus:border-yellow-400"
      dir="rtl"
    />
  );
}

function ImageBlock({
  block,
  onChange,
  onOpenMediaPicker,
}: {
  block: ContentBlock;
  onChange: (data: Record<string, unknown>) => void;
  onOpenMediaPicker?: () => void;
}) {
  const fileId = block.data.fileId as string | null;
  const alt = String(block.data.alt ?? "");
  const caption = String(block.data.caption ?? "");

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onOpenMediaPicker}
          className="px-3 py-1.5 bg-yellow-400 hover:bg-yellow-500 text-neutral-950 font-semibold text-sm rounded-lg"
        >
          {fileId ? "تغییر تصویر" : "انتخاب تصویر"}
        </button>
        <span className="text-xs text-neutral-500">
          از کتابخانه رسانه یا بارگذاری جدید
        </span>
      </div>

      {fileId && (
        <div className="relative bg-neutral-900 rounded-lg overflow-hidden border border-neutral-800">
          <img
            src={mediaUrl(fileId)}
            alt={alt || "تصویر بلوک"}
            className="w-full h-auto max-h-64 object-contain"
          />
          <button
            type="button"
            onClick={() => onChange({ ...block.data, fileId: null, storageProvider: "telegram" })}
            className="absolute top-2 left-2 p-1 bg-black/50 hover:bg-red-500 rounded text-neutral-100"
            aria-label="حذف تصویر"
          >
            <Trash2 size={16} />
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <input
          type="text"
          value={alt}
          onChange={(e) => onChange({ ...block.data, alt: e.target.value })}
          placeholder="متن جایگزین (alt)"
          className="bg-neutral-900 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400"
        />
        <input
          type="text"
          value={caption}
          onChange={(e) => onChange({ ...block.data, caption: e.target.value })}
          placeholder="زیرنویس (اختیاری)"
          className="bg-neutral-900 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400"
        />
      </div>
    </div>
  );
}

function ListBlock({
  block,
  onChange,
}: {
  block: ContentBlock;
  onChange: (data: Record<string, unknown>) => void;
}) {
  const items = (block.data.items as string[]) ?? [""];
  const style = (block.data.style as "bullet" | "numbered") ?? "bullet";

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <span className="text-xs text-neutral-500 shrink-0">نوع لیست:</span>
        <select
          value={style}
          onChange={(e) => onChange({ ...block.data, style: e.target.value })}
          className="bg-neutral-900 border border-neutral-700 rounded px-2 py-1 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400"
        >
          <option value="bullet">نقطه‌دار</option>
          <option value="numbered">شماره‌دار</option>
        </select>
      </div>

      <div className="space-y-2">
        {items.map((item, idx) => (
          <div key={idx} className="flex items-center gap-2">
            <span className="text-neutral-500 text-sm w-6 text-center">
              {style === "numbered" ? `${idx + 1}.` : "•"}
            </span>
            <input
              type="text"
              value={item}
              onChange={(e) => {
                const newItems = [...items];
                newItems[idx] = e.target.value;
                onChange({ ...block.data, items: newItems });
              }}
              placeholder={`آیتم ${idx + 1}`}
              className="flex-1 bg-neutral-900 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400"
              dir="auto"
            />
            <button
              type="button"
              onClick={() => {
                const newItems = items.filter((_, i) => i !== idx);
                onChange({ ...block.data, items: newItems });
              }}
              className="p-1.5 text-neutral-500 hover:text-red-400"
              aria-label="حذف آیتم"
            >
              <Trash2 size={16} />
            </button>
          </div>
        ))}
        <button
          type="button"
          onClick={() => onChange({ ...block.data, items: [...items, ""] })}
          className="w-full justify-center py-2 text-sm text-neutral-400 hover:text-yellow-400 border border-dashed border-neutral-700 rounded-lg"
        >
          <Plus size={16} className="inline-block ml-1" /> افزودن آیتم
        </button>
      </div>
    </div>
  );
}

function ButtonBlock({
  block,
  onChange,
}: {
  block: ContentBlock;
  onChange: (data: Record<string, unknown>) => void;
}) {
  const label = String(block.data.label ?? "");
  const href = String(block.data.href ?? "");
  const variant = (block.data.variant as "primary" | "secondary" | "outline") ?? "primary";

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <input
          type="text"
          value={label}
          onChange={(e) => onChange({ ...block.data, label: e.target.value })}
          placeholder="برچسب دکمه"
          className="bg-neutral-900 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400"
        />
        <input
          type="text"
          value={href}
          onChange={(e) => onChange({ ...block.data, href: e.target.value })}
          placeholder="لینک (مثال: /contact یا https://...)"
          className="sm:col-span-2 bg-neutral-900 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400"
        />
      </div>

      <div className="flex items-center gap-2">
        <span className="text-sm text-neutral-400">سبک:</span>
        <select
          value={variant}
          onChange={(e) => onChange({ ...block.data, variant: e.target.value })}
          className="bg-neutral-900 border border-neutral-700 rounded px-2 py-1 text-sm text-neutral-100"
        >
          <option value="primary">اصلی (زرد)</option>
          <option value="secondary">ثانویه (خاکستری)</option>
          <option value="outline">خط‌دار</option>
        </select>
      </div>

      <div className="pt-2 border-t border-neutral-800">
        <span className="text-xs text-neutral-500">پیش‌نمایش:</span>
        <div className="mt-1 flex gap-2">
          <button
            type="button"
            disabled
            className={`px-4 py-2 rounded-lg text-sm font-medium ${
              variant === "primary"
                ? "bg-yellow-400 text-neutral-950"
                : variant === "secondary"
                  ? "bg-neutral-700 text-neutral-100"
                  : "bg-transparent border border-neutral-600 text-neutral-300"
            }`}
          >
            {label || "برچسب دکمه"}
          </button>
        </div>
      </div>
    </div>
  );
}

function TableBlock({
  block,
  onChange,
}: {
  block: ContentBlock;
  onChange: (data: Record<string, unknown>) => void;
}) {
  const headers = (block.data.headers as string[]) ?? ["", ""];
  const rows = (block.data.rows as string[][]) ?? [["", ""], ["", ""]];

  const handleHeaderChange = (idx: number, value: string) => {
    const newHeaders = [...headers];
    newHeaders[idx] = value;
    onChange({ ...block.data, headers: newHeaders });
  };

  const handleCellChange = (rowIdx: number, colIdx: number, value: string) => {
    const newRows = rows.map((r, i) =>
      i === rowIdx ? r.map((c, j) => (j === colIdx ? value : c)) : r
    );
    onChange({ ...block.data, rows: newRows });
  };

  const addColumn = () => {
    onChange({
      ...block.data,
      headers: [...headers, ""],
      rows: rows.map((r) => [...r, ""]),
    });
  };

  const removeColumn = (idx: number) => {
    if (headers.length <= 1) return;
    onChange({
      ...block.data,
      headers: headers.filter((_, i) => i !== idx),
      rows: rows.map((r) => r.filter((_, i) => i !== idx)),
    });
  };

  const addRow = () => {
    onChange({ ...block.data, rows: [...rows, headers.map(() => "")] });
  };

  const removeRow = (idx: number) => {
    if (rows.length <= 1) return;
    onChange({ ...block.data, rows: rows.filter((_, i) => i !== idx) });
  };

  return (
    <div className="space-y-3">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-neutral-900">
              {headers.map((_, idx) => (
                <th key={idx} className="p-2 text-right">
                  <div className="flex items-center gap-1">
                    <input
                      type="text"
                      value={headers[idx]}
                      onChange={(e) => handleHeaderChange(idx, e.target.value)}
                      className="w-24 bg-neutral-800 border border-neutral-700 rounded px-2 py-1 text-xs text-neutral-100 focus:outline-none focus:border-yellow-400"
                    />
                    <button
                      type="button"
                      onClick={() => removeColumn(idx)}
                      className="p-0.5 text-neutral-500 hover:text-red-400"
                      aria-label="حذف ستون"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </th>
              ))}
              <th className="p-2 w-10">
                <button
                  type="button"
                  onClick={addColumn}
                  className="w-full p-1.5 text-neutral-400 hover:text-yellow-400 border border-dashed border-neutral-700 rounded"
                  aria-label="افزودن ستون"
                >
                  <Plus size={14} />
                </button>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, rowIdx) => (
              <tr key={rowIdx} className="border-t border-neutral-800">
                {row.map((cell, colIdx) => (
                  <td key={colIdx} className="p-1">
                    <input
                      type="text"
                      value={cell}
                      onChange={(e) => handleCellChange(rowIdx, colIdx, e.target.value)}
                      className="w-full bg-neutral-800 border border-neutral-700 rounded px-2 py-1 text-xs text-neutral-100 focus:outline-none focus:border-yellow-400"
                    />
                  </td>
                ))}
                <td className="p-1 w-10">
                  <button
                    type="button"
                    onClick={() => removeRow(rowIdx)}
                    className="w-full p-1.5 text-neutral-500 hover:text-red-400"
                    aria-label="حذف ردیف"
                  >
                    <Trash2 size={12} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex justify-end">
        <button
          type="button"
          onClick={addRow}
          className="px-3 py-1.5 text-sm text-neutral-400 hover:text-yellow-400 border border-dashed border-neutral-700 rounded"
        >
          <Plus size={14} className="inline-block ml-1" /> افزودن ردیف
        </button>
      </div>
    </div>
  );
}

function VideoBlock({
  block,
  onChange,
}: {
  block: ContentBlock;
  onChange: (data: Record<string, unknown>) => void;
}) {
  const src = String(block.data.src ?? "");
  const poster = String(block.data.poster ?? "");
  const caption = String(block.data.caption ?? "");

  return (
    <div className="space-y-3">
      <input
        type="url"
        value={src}
        onChange={(e) => onChange({ ...block.data, src: e.target.value })}
        placeholder="https://example.com/video.mp4"
        dir="ltr"
        className="w-full bg-neutral-900 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400"
      />
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <input
          type="url"
          value={poster}
          onChange={(e) => onChange({ ...block.data, poster: e.target.value })}
          placeholder="لینک تصویر پوستر (اختیاری)"
          dir="ltr"
          className="bg-neutral-900 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400"
        />
        <input
          type="text"
          value={caption}
          onChange={(e) => onChange({ ...block.data, caption: e.target.value })}
          placeholder="زیرنویس (اختیاری)"
          className="bg-neutral-900 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400"
        />
      </div>

      <p className="text-xs text-neutral-500">
        فقط پیوند مستقیم فایل ویدیو (mp4/webm) مجاز است — فرمت‌های جاسازی‌شده (iframe)
        پشتیبانی نمی‌شوند.
      </p>
    </div>
  );
}

/**
 * نقل‌قول / کادر نکته — an italic blockquote (`quote`) or a highlighted
 * callout box (`callout`) rendered by ContentBlockRenderer.
 */
function QuoteBlock({
  block,
  onChange,
}: {
  block: ContentBlock;
  onChange: (data: Record<string, unknown>) => void;
}) {
  const style = block.data.style === "callout" ? "callout" : "quote";
  const text = String(block.data.text ?? "");
  const cite = String(block.data.cite ?? "");

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <span className="text-xs text-neutral-500 shrink-0">نوع:</span>
        <select
          value={style}
          onChange={(e) => onChange({ ...block.data, style: e.target.value })}
          className="bg-neutral-900 border border-neutral-700 rounded px-2 py-1 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400"
        >
          <option value="quote">نقل‌قول</option>
          <option value="callout">کادر نکته</option>
        </select>
      </div>

      <textarea
        value={text}
        onChange={(e) => onChange({ ...block.data, text: e.target.value })}
        placeholder={
          style === "callout"
            ? "متن نکته / هشدار را وارد کنید..."
            : "متن نقل‌قول را وارد کنید..."
        }
        className="min-h-[100px] w-full resize-y bg-neutral-900 border border-neutral-700 rounded-lg px-3 py-2.5 text-sm leading-relaxed text-neutral-100 focus:outline-none focus:border-yellow-400"
        dir="rtl"
      />

      <input
        type="text"
        value={cite}
        onChange={(e) => onChange({ ...block.data, cite: e.target.value })}
        placeholder="منبع / گوینده (اختیاری)"
        className="w-full bg-neutral-900 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400"
        dir="rtl"
      />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Block Renderer Map
// ---------------------------------------------------------------------------

const BlockComponents: Record<ContentBlockType, React.FC<{
  block: ContentBlock;
  onChange: (data: Record<string, unknown>) => void;
  onOpenMediaPicker?: () => void;
}>> = {
  heading: HeadingBlock,
  paragraph: ParagraphBlock,
  image: ImageBlock,
  list: ListBlock,
  button: ButtonBlock,
  table: TableBlock,
  video: VideoBlock,
  quote: QuoteBlock,
};

// ---------------------------------------------------------------------------
// ContentBlockEditor Main Component
// ---------------------------------------------------------------------------

interface ContentBlockEditorProps {
  value: ContentBlock[];
  onChange: (blocks: ContentBlock[]) => void;
  placeholder?: string;
}

export function ContentBlockEditor({ value, onChange, placeholder = "محتوا را اینجا بسازید..." }: ContentBlockEditorProps) {
  const [blocks, setBlocks] = useState<ContentBlock[]>(value);
  const [mediaPickerOpen, setMediaPickerOpen] = useState(false);
  const [activeImageBlockId, setActiveImageBlockId] = useState<string | null>(null);
  const [showAddMenu, setShowAddMenu] = useState(false);
  /** Viewport position of the add-block menu — computed when it opens. */
  const [menuPos, setMenuPos] = useState<React.CSSProperties | null>(null);
  const addMenuRef = useRef<HTMLButtonElement>(null);
  const onChangeRef = useRef(onChange);

  // Keep the latest parent callback in a ref: parents pass an inline arrow,
  // so its identity changes on every render. Depending on it in an effect
  // that calls `onChange` used to re-run the effect forever (setState →
  // re-render → new callback → effect…), so emission is keyed on `blocks`
  // only and always goes through the ref.
  useEffect(() => {
    onChangeRef.current = onChange;
  });

  useEffect(() => {
    onChangeRef.current(blocks);
  }, [blocks]);

  // The menu is `fixed`, so a scroll of the modal body (or any resize)
  // would detach it from its anchor — close it instead.
  useEffect(() => {
    if (!showAddMenu) return;
    const close = () => setShowAddMenu(false);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [showAddMenu]);

  /**
   * Open the «افزودن بلوک» menu anchored to its button, measured inside the
   * click handler (no measurement effect needed): it opens downward when
   * there is more room below, upward otherwise, is clamped to the viewport
   * horizontally, and caps its own height so it can never overflow.
   */
  const openAddMenu = useCallback((anchor: HTMLElement | null) => {
    if (!anchor) return;
    const rect = anchor.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom - 16;
    const spaceAbove = rect.top - 16;
    const openBelow = spaceBelow >= spaceAbove;

    // RTL: the menu's right edge follows the anchor's right edge.
    const anchoredRight = window.innerWidth - rect.right;
    const right = Math.max(
      8,
      Math.min(anchoredRight, window.innerWidth - 240 - 8),
    );

    setMenuPos(
      openBelow
        ? { top: rect.bottom + 8, right, maxHeight: Math.max(140, spaceBelow) }
        : {
            bottom: window.innerHeight - rect.top + 8,
            right,
            maxHeight: Math.max(140, spaceAbove),
          },
    );
    setShowAddMenu(true);
  }, []);

  // Handle media picker selection
  const handleMediaSelect = useCallback((assets: { fileId: string; storageProvider: string }[]) => {
    if (assets.length > 0 && activeImageBlockId) {
      setBlocks((prev) =>
        prev.map((b) =>
          b.id === activeImageBlockId
            ? { ...b, data: { ...b.data, fileId: assets[0].fileId, storageProvider: assets[0].storageProvider } }
            : b
        )
      );
    }
    setMediaPickerOpen(false);
    setActiveImageBlockId(null);
  }, [activeImageBlockId]);

  const handleBlockChange = useCallback(
    (blockId: string, newData: Record<string, unknown>) => {
      setBlocks((prev) =>
        prev.map((b) => (b.id === blockId ? { ...b, data: newData } : b))
      );
    },
    []
  );

  const addBlock = useCallback(
    (type: ContentBlockType) => {
      const newBlock = createBlock(type);
      setBlocks((prev) => [...prev, newBlock]);
      setShowAddMenu(false);
    },
    []
  );

  const removeBlock = useCallback((blockId: string) => {
    setBlocks((prev) => prev.filter((b) => b.id !== blockId));
  }, []);

  const moveBlock = useCallback((blockId: string, direction: "up" | "down") => {
    setBlocks((prev) => {
      const idx = prev.findIndex((b) => b.id === blockId);
      if (idx === -1) return prev;
      if (direction === "up" && idx === 0) return prev;
      if (direction === "down" && idx === prev.length - 1) return prev;

      const newBlocks = [...prev];
      const targetIdx = direction === "up" ? idx - 1 : idx + 1;
      [newBlocks[idx], newBlocks[targetIdx]] = [newBlocks[targetIdx], newBlocks[idx]];
      return newBlocks;
    });
  }, []);

  return (
    <div className="relative">
      {/* Blocks List */}
      <div className="space-y-3">
        {blocks.length === 0 ? (
          <div
            role="button"
            tabIndex={0}
            className="border-2 border-dashed border-neutral-700 rounded-xl p-10 text-center cursor-pointer hover:border-yellow-400/60 hover:bg-neutral-900/40 transition-colors"
            onClick={() => openAddMenu(addMenuRef.current)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                openAddMenu(addMenuRef.current);
              }
            }}
          >
            <div className="mx-auto w-12 h-12 rounded-full bg-neutral-900 flex items-center justify-center mb-3">
              <Plus size={24} className="text-neutral-600" />
            </div>
            <p className="text-neutral-400 mb-2">{placeholder}</p>
            <p className="text-xs text-neutral-500">روی این بخش کلیک کنید یا از منوی زیر بلوک اضافه کنید</p>
          </div>
        ) : (
          blocks.map((block, index) => {
            const meta = BLOCK_TYPES.find((t) => t.type === block.type);
            const Component = BlockComponents[block.type];
            return (
              <div
                key={block.id}
                className="rounded-lg border border-neutral-800 bg-neutral-950 overflow-hidden"
                data-block-id={block.id}
              >
                {/* Single header row: type label/icon on the right (RTL),
                    move/delete actions on the left — never overlapping. */}
                <div className="flex items-center justify-between gap-2 border-b border-neutral-800 bg-neutral-900/70 px-3 py-2">
                  <div className="flex items-center gap-2 min-w-0 text-sm text-neutral-300">
                    <span className="shrink-0 text-yellow-400">{meta?.icon}</span>
                    <span className="truncate">{meta?.label ?? "بلوک"}</span>
                    <span className="hidden sm:inline text-[10px] text-neutral-500 shrink-0">
                      {index + 1} از {blocks.length}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => moveBlock(block.id, "up")}
                      disabled={index === 0}
                      title="انتقال به بالا"
                      className="p-1.5 rounded-md text-neutral-400 transition-colors hover:bg-neutral-800 hover:text-yellow-400 disabled:opacity-30 disabled:pointer-events-none"
                      aria-label="انتقال به بالا"
                    >
                      <ChevronUp size={16} />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveBlock(block.id, "down")}
                      disabled={index === blocks.length - 1}
                      title="انتقال به پایین"
                      className="p-1.5 rounded-md text-neutral-400 transition-colors hover:bg-neutral-800 hover:text-yellow-400 disabled:opacity-30 disabled:pointer-events-none"
                      aria-label="انتقال به پایین"
                    >
                      <ChevronDown size={16} />
                    </button>
                    <span className="mx-1 h-5 w-px bg-neutral-800" aria-hidden="true" />
                    <button
                      type="button"
                      onClick={() => removeBlock(block.id)}
                      title="حذف بلوک"
                      className="p-1.5 rounded-md text-neutral-400 transition-colors hover:bg-red-950/60 hover:text-red-400"
                      aria-label="حذف بلوک"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>

                {/* Block content — full width of the card */}
                <div className="p-4">
                  <Component
                    block={block}
                    onChange={(data) => handleBlockChange(block.id, data)}
                    onOpenMediaPicker={() => {
                      setActiveImageBlockId(block.id);
                      setMediaPickerOpen(true);
                    }}
                  />
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Add block button */}
      <div className="mt-4 flex justify-center">
        <button
          type="button"
          ref={addMenuRef}
          data-add-menu
          onClick={(e) => {
            if (showAddMenu) {
              setShowAddMenu(false);
            } else {
              openAddMenu(e.currentTarget);
            }
          }}
          className="flex items-center gap-2 px-4 py-2 bg-neutral-900 border border-dashed border-neutral-700 rounded-lg text-neutral-300 hover:border-yellow-400 hover:text-yellow-400 transition-colors"
        >
          <Plus size={18} />
          <span>افزودن بلوک</span>
        </button>
      </div>

      {/* Add block dropdown menu — viewport-clamped, opens up when short on space */}
      {showAddMenu && (
        <div
          className="fixed z-50 bg-neutral-900 border border-neutral-700 rounded-lg shadow-2xl py-1 min-w-[210px] overflow-y-auto"
          style={menuPos ?? { top: 0, right: 0 }}
          onClick={(e) => e.stopPropagation()}
        >
          {BLOCK_TYPES.map(({ type, label, menuLabel, icon }) => (
            <button
              key={type}
              type="button"
              onClick={() => addBlock(type)}
              className="w-full flex items-center gap-3 px-4 py-2 text-right text-sm text-neutral-200 hover:bg-neutral-800 hover:text-yellow-400"
            >
              <span className="shrink-0 text-neutral-400">{icon}</span>
              <span>{menuLabel ?? label}</span>
            </button>
          ))}
        </div>
      )}

      {/* Media Picker Modal */}
      <MediaPickerModal
        open={mediaPickerOpen}
        onClose={() => {
          setMediaPickerOpen(false);
          setActiveImageBlockId(null);
        }}
        onSelect={handleMediaSelect}
        title="انتخاب تصویر برای بلوک"
        multiple={false}
      />

      {/* Click outside to close add menu */}
      <div
        className="fixed inset-0 z-40"
        onClick={() => setShowAddMenu(false)}
        style={{ display: showAddMenu ? "block" : "none" }}
      />
    </div>
  );
}