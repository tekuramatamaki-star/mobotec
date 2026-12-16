"use client";

/**
 * PhoneListEditor — clean multi phone-number list editor («شماره‌های تماس»).
 *
 * One `dir="ltr"` input box per number plus «+ افزودن شماره جدید» and a
 * per-row remove button (shown only while more than one row exists), so the
 * admin never has to type hyphens or separators between numbers.
 *
 * Controlled component: the parent owns the `string[]` rows and persists
 * them joined with `\n` (the canonical storage format). The reading side is
 * `parsePhoneNumbers()` from `@/lib/contact-template`, which also understands
 * legacy single-string values — no schema migration required.
 */
import { Plus, Trash2 } from "lucide-react";

interface PhoneListEditorProps {
  /** Current rows (raw, as typed — empty array allowed). */
  phones: string[];
  onChange: (phones: string[]) => void;
  /** Accessible label applied to every input (defaults to «شماره تلفن»). */
  ariaLabel?: string;
  /** Placeholder shown in empty rows (LTR digits). */
  placeholder?: string;
}

export default function PhoneListEditor({
  phones,
  onChange,
  ariaLabel = "شماره تلفن",
  placeholder = "09xxxxxxxxx",
}: PhoneListEditorProps) {
  // Always render at least one row so the admin can start typing right away.
  const rows = phones.length > 0 ? phones : [""];

  const setRow = (index: number, value: string): void => {
    onChange(rows.map((row, i) => (i === index ? value : row)));
  };

  const removeRow = (index: number): void => {
    if (rows.length <= 1) return;
    onChange(rows.filter((_, i) => i !== index));
  };

  const addRow = (): void => {
    onChange([...rows, ""]);
  };

  return (
    <div className="flex flex-col gap-2">
      {rows.map((row, index) => (
        <div key={index} className="flex items-center gap-2">
          <input
            type="tel"
            inputMode="tel"
            dir="ltr"
            value={row}
            onChange={(e) => setRow(index, e.target.value)}
            aria-label={`${ariaLabel} ${index + 1}`}
            placeholder={placeholder}
            className="flex-1 min-w-0 bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400 text-left"
          />
          {rows.length > 1 && (
            <button
              type="button"
              onClick={() => removeRow(index)}
              aria-label={`حذف شماره ${index + 1}`}
              className="shrink-0 p-2 rounded-lg border border-neutral-700 text-neutral-500 hover:text-red-400 hover:border-red-400/60 transition-colors"
            >
              <Trash2 size={16} />
            </button>
          )}
        </div>
      ))}
      <button
        type="button"
        onClick={addRow}
        className="self-start flex items-center gap-1 px-3 py-1.5 rounded-lg border border-neutral-700 text-sm text-neutral-300 hover:border-yellow-400 hover:text-yellow-400 transition-colors"
      >
        <Plus size={14} />
        افزودن شماره جدید
      </button>
    </div>
  );
}
