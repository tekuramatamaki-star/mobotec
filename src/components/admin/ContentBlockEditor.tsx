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
} from "lucide-react";

import { MediaPickerModal } from "./MediaPickerModal";
import { Badge } from "./ui";
import { mediaUrl } from "@/lib/media";

import type { ContentBlock, ContentBlockType } from "@/services/db/content";

// ---------------------------------------------------------------------------
// Block type definitions & default data factories
// ---------------------------------------------------------------------------

const BLOCK_TYPES: { type: ContentBlockType; label: string; icon: React.ReactNode }[] = [
  { type: "heading", label: "تیتر", icon: <Heading1 size={18} /> },
  { type: "paragraph", label: "متن", icon: <AlignLeft size={18} /> },
  { type: "image", label: "تصویر", icon: <ImageIcon size={18} /> },
  { type: "list", label: "لیست", icon: <List size={18} /> },
  { type: "button", label: "دکمه/لینک", icon: <MousePointer2 size={18} /> },
  { type: "table", label: "جدول", icon: <Table size={18} /> },
  { type: "video", label: "ویدیو (HTML5)", icon: <Video size={18} /> },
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
    <div className="space-y-2 p-4 bg-neutral-950 border border-neutral-700 rounded-lg">
      <div className="flex items-center gap-2">
        <Badge className="text-xs">
          تیتر
        </Badge>
        <select
          value={String(block.data.level ?? 2)}
          onChange={(e) => onChange({ ...block.data, level: parseInt(e.target.value, 10) })}
          className="bg-neutral-900 border border-neutral-700 rounded px-2 py-1 text-sm text-neutral-100 w-20"
        >
          <option value="2">H2</option>
          <option value="3">H3</option>
        </select>
      </div>
      <textarea
        value={String(block.data.text ?? "")}
        onChange={(e) => onChange({ ...block.data, text: e.target.value })}
        placeholder="متن تیتر را وارد کنید..."
        className="w-full bg-neutral-900 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400 min-h-[44px] resize-y"
        dir="auto"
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
    <div className="space-y-2 p-4 bg-neutral-950 border border-neutral-700 rounded-lg">
      <Badge className="text-xs">
        متن
      </Badge>
      <textarea
        value={String(block.data.text ?? "")}
        onChange={(e) => onChange({ ...block.data, text: e.target.value })}
        placeholder="متن پاراگراف را وارد کنید..."
        className="w-full bg-neutral-900 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400 min-h-[60px] resize-y"
        dir="auto"
      />
    </div>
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
    <div className="space-y-2 p-4 bg-neutral-950 border border-neutral-700 rounded-lg">
      <div className="flex items-center gap-2">
        <Badge className="text-xs">
          تصویر
        </Badge>
        <button
          type="button"
          onClick={onOpenMediaPicker}
          className="px-3 py-1.5 bg-yellow-400 hover:bg-yellow-500 text-neutral-950 font-semibold text-sm rounded-lg"
        >
          {fileId ? "تغییر تصویر" : "انتخاب تصویر"}
        </button>
      </div>

      {fileId && (
        <div className="relative bg-neutral-900 rounded-lg overflow-hidden">
          <img
            src={mediaUrl(fileId)}
            alt={alt || "تصویر بلوک"}
            className="w-full h-auto max-h-64 object-contain"
          />
          {fileId && (
            <button
              type="button"
              onClick={() => onChange({ ...block.data, fileId: null, storageProvider: "telegram" })}
              className="absolute top-2 left-2 p-1 bg-black/50 hover:bg-red-500 rounded text-neutral-100"
              aria-label="حذف تصویر"
            >
              <Trash2 size={16} />
            </button>
          )}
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
    <div className="space-y-2 p-4 bg-neutral-950 border border-neutral-700 rounded-lg">
      <div className="flex items-center gap-2">
        <Badge className="text-xs">
          لیست
        </Badge>
        <select
          value={style}
          onChange={(e) => onChange({ ...block.data, style: e.target.value })}
          className="bg-neutral-900 border border-neutral-700 rounded px-2 py-1 text-sm text-neutral-100"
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
    <div className="space-y-2 p-4 bg-neutral-950 border border-neutral-700 rounded-lg">
      <Badge className="text-xs">
        دکمه/لینک
      </Badge>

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
    <div className="space-y-2 p-4 bg-neutral-950 border border-neutral-700 rounded-lg">
      <Badge className="text-xs">
        جدول
      </Badge>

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
    <div className="space-y-2 p-4 bg-neutral-950 border border-neutral-700 rounded-lg">
      <div className="flex items-center gap-2">
        <Badge className="text-xs">
          ویدیو (HTML5)
        </Badge>
        <span className="text-xs text-neutral-500">پخش‌کننده بومی مرورگر</span>
      </div>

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
  const [addMenuAnchor, setAddMenuAnchor] = useState<HTMLElement | null>(null);
  const [showAddMenu, setShowAddMenu] = useState(false);
  const addMenuRef = useRef<HTMLButtonElement>(null);

  // Sync with parent value via effect (not during render)
  useEffect(() => {
    onChange(blocks);
  }, [blocks, onChange]);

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
            className="border-2 border-dashed border-neutral-700 rounded-xl p-10 text-center"
            onClick={() => setAddMenuAnchor(document.querySelector('[data-add-menu]') as HTMLElement | null)}
          >
            <div className="mx-auto w-12 h-12 rounded-full bg-neutral-900 flex items-center justify-center mb-3">
              <Plus size={24} className="text-neutral-600" />
            </div>
            <p className="text-neutral-400 mb-2">{placeholder}</p>
            <p className="text-xs text-neutral-500">روی این بخش کلیک کنید یا از منوی زیر بلوک اضافه کنید</p>
          </div>
        ) : (
          blocks.map((block, index) => {
            const Component = BlockComponents[block.type];
            return (
              <div
                key={block.id}
                className="relative group"
                data-block-id={block.id}
              >
                {/* Drag handle & actions */}
                <div className="absolute right-0 top-1/2 -translate-y-1/2 -translate-x-10 flex flex-col items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none group-has-focus-within:opacity-100">
                  <button
                    type="button"
                    onClick={() => moveBlock(block.id, "up")}
                    disabled={index === 0}
                    className="p-1.5 bg-neutral-900 border border-neutral-700 rounded hover:bg-yellow-400 hover:border-yellow-400 hover:text-neutral-950 disabled:opacity-30 disabled:cursor-not-allowed"
                    aria-label="انتقال به بالا"
                  >
                    <ChevronUp size={14} />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveBlock(block.id, "down")}
                    disabled={index === blocks.length - 1}
                    className="p-1.5 bg-neutral-900 border border-neutral-700 rounded hover:bg-yellow-400 hover:border-yellow-400 hover:text-neutral-950 disabled:opacity-30 disabled:cursor-not-allowed"
                    aria-label="انتقال به پایین"
                  >
                    <ChevronDown size={14} />
                  </button>
                  <button
                    type="button"
                    onClick={() => removeBlock(block.id)}
                    className="p-1.5 bg-neutral-900 border border-neutral-700 rounded hover:bg-red-500 hover:border-red-500 hover:text-neutral-100"
                    aria-label="حذف بلوک"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>

                {/* Block content */}
                <div className="pr-12">
                  <Component
                    block={block}
                    onChange={(data) => handleBlockChange(block.id, data)}
                    onOpenMediaPicker={() => {
                      setActiveImageBlockId(block.id);
                      setMediaPickerOpen(true);
                    }}
                  />
                </div>

                {/* Block type badge */}
                <div className="absolute left-3 top-3 flex items-center gap-1">
                  <Badge className="text-[10px]">
                    {BLOCK_TYPES.find((t) => t.type === block.type)?.label}
                  </Badge>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Add block floating button */}
      <div className="mt-4 flex justify-center">
        <button
          type="button"
          ref={addMenuRef}
          data-add-menu
          onClick={(e) => {
            setAddMenuAnchor(e.currentTarget);
            setShowAddMenu(!showAddMenu);
          }}
          className="flex items-center gap-2 px-4 py-2 bg-neutral-900 border border-dashed border-neutral-700 rounded-lg text-neutral-300 hover:border-yellow-400 hover:text-yellow-400 transition-colors"
        >
          <Plus size={18} />
          <span>افزودن بلوک</span>
        </button>
      </div>

      {/* Add block dropdown menu */}
      {showAddMenu && addMenuAnchor && (
        <div
          className="fixed z-50 bg-neutral-900 border border-neutral-700 rounded-lg shadow-xl py-1 min-w-[180px]"
          style={{
            top: addMenuAnchor.getBoundingClientRect().bottom + window.scrollY + 8,
            right: window.innerWidth - addMenuAnchor.getBoundingClientRect().right,
          }}
          onClick={(e) => e.stopPropagation()}
        >
          {BLOCK_TYPES.map(({ type, label, icon }) => (
            <button
              key={type}
              type="button"
              onClick={() => addBlock(type)}
              className="w-full flex items-center gap-3 px-4 py-2 text-right text-sm text-neutral-200 hover:bg-neutral-800"
            >
              {icon}
              <span>{label}</span>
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