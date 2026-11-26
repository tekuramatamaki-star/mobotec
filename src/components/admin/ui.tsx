"use client";

/**
 * Shared admin UI primitives (Black & Yellow theme, RTL-first).
 *
 * Used by the media library, categories, brands and products pages so every
 * dialog/switch/badge in the panel behaves and looks the same.
 */
import { useEffect } from "react";
import { X } from "lucide-react";

import { toPersianDigits } from "@/lib/persian";

// ---------------------------------------------------------------------------
// Modal
// ---------------------------------------------------------------------------

const MODAL_WIDTHS = {
  md: "max-w-lg",
  lg: "max-w-2xl",
  xl: "max-w-4xl",
} as const;

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  size?: keyof typeof MODAL_WIDTHS;
}

/**
 * RTL dialog: overlay click / Escape closes it. Rendered inline (no portal)
 * — `z-[60]` keeps it above the sidebar drawer (z-50) and its overlay (z-40).
 */
export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = "md",
}: ModalProps) {
  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-start justify-center overflow-y-auto bg-black/70 p-4 sm:p-6"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      role="presentation"
    >
      <div
        className={`relative my-6 w-full ${MODAL_WIDTHS[size]} bg-neutral-900 border border-neutral-800 rounded-xl shadow-2xl`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <div className="flex items-start justify-between gap-4 px-5 pt-5 pb-4 border-b border-neutral-800">
          <div>
            <h2 className="text-lg font-bold text-neutral-50">{title}</h2>
            {description ? (
              <p className="mt-1 text-sm text-neutral-400">{description}</p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-neutral-400 hover:text-neutral-100 hover:bg-neutral-800 transition-colors"
            aria-label="بستن"
          >
            <X size={18} />
          </button>
        </div>

        <div className="px-5 py-4">{children}</div>

        {footer ? (
          <div className="px-5 py-4 border-t border-neutral-800 flex items-center justify-end gap-3">
            {footer}
          </div>
        ) : null}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Confirm dialog
// ---------------------------------------------------------------------------

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: React.ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  pending?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = "تایید",
  cancelLabel = "انصراف",
  danger = false,
  pending = false,
  onConfirm,
  onClose,
}: ConfirmDialogProps) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            disabled={pending}
            className="px-4 py-2 rounded-lg border border-neutral-700 text-neutral-300 hover:bg-neutral-800 transition-colors text-sm disabled:opacity-50"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={pending}
            className={`px-4 py-2 rounded-lg font-semibold text-sm transition-colors disabled:opacity-50 ${
              danger
                ? "bg-red-600 hover:bg-red-500 text-white"
                : "bg-yellow-400 hover:bg-yellow-500 text-neutral-950"
            }`}
          >
            {pending ? "در حال پردازش..." : confirmLabel}
          </button>
        </>
      }
    >
      <div className="text-sm text-neutral-300 leading-7">{message}</div>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Toggle (switch)
// ---------------------------------------------------------------------------

export interface ToggleProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: string;
  disabled?: boolean;
  ariaLabel?: string;
}

/** Yellow-on-dark switch. Knob sits at the RTL start (right) when off. */
export function Toggle({
  checked,
  onChange,
  label,
  disabled = false,
  ariaLabel,
}: ToggleProps) {
  const control = (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel ?? label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors disabled:opacity-50 ${
        checked ? "bg-yellow-400" : "bg-neutral-700"
      }`}
    >
      <span
        className={`absolute top-1 h-4 w-4 rounded-full bg-neutral-950 transition-all ${
          checked ? "left-1" : "right-1"
        }`}
      />
    </button>
  );

  if (!label) return control;

  return (
    <label className="inline-flex items-center gap-2 cursor-pointer">
      {control}
      <span className="text-sm text-neutral-300">{label}</span>
    </label>
  );
}

// ---------------------------------------------------------------------------
// Badge
// ---------------------------------------------------------------------------

export type BadgeTone = "gray" | "green" | "yellow" | "red" | "blue" | "purple";

const BADGE_TONES: Record<BadgeTone, string> = {
  gray: "bg-neutral-800 text-neutral-300 border-neutral-700",
  green: "bg-green-900/30 text-green-400 border-green-800",
  yellow: "bg-yellow-400/10 text-yellow-400 border-yellow-700/50",
  red: "bg-red-900/30 text-red-400 border-red-800",
  blue: "bg-sky-900/30 text-sky-400 border-sky-800",
  purple: "bg-purple-900/30 text-purple-400 border-purple-800",
};

export function Badge({
  children,
  tone = "gray",
  className = "",
}: {
  children: React.ReactNode;
  tone?: BadgeTone;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-xs font-medium ${BADGE_TONES[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

// ---------------------------------------------------------------------------
// Empty state
// ---------------------------------------------------------------------------

export function EmptyState({
  title,
  hint,
  action,
}: {
  title: string;
  hint?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="text-center py-12 px-4">
      <p className="text-neutral-300 font-medium">{title}</p>
      {hint ? <p className="mt-1 text-sm text-neutral-500">{hint}</p> : null}
      {action ? <div className="mt-4 flex justify-center">{action}</div> : null}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Pagination
// ---------------------------------------------------------------------------

export interface PaginationProps {
  page: number;
  totalPages: number;
  onChange: (page: number) => void;
  /** Persian total count shown next to the controls. */
  total?: number;
}

function pageWindow(page: number, totalPages: number): number[] {
  const start = Math.max(1, Math.min(page - 2, totalPages - 4));
  const end = Math.min(totalPages, start + 4);
  const pages: number[] = [];
  for (let value = start; value <= end; value += 1) pages.push(value);
  return pages;
}

/** RTL pagination with Persian digits; hidden when there is a single page. */
export function Pagination({ page, totalPages, onChange, total }: PaginationProps) {
  if (totalPages <= 1) return null;

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 pt-4">
      {total !== undefined ? (
        <span className="text-xs text-neutral-500">
          {toPersianDigits(total)} مورد
        </span>
      ) : (
        <span />
      )}

      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => onChange(page - 1)}
          disabled={page <= 1}
          className="px-3 py-1.5 rounded-lg border border-neutral-800 text-sm text-neutral-300 hover:bg-neutral-800 disabled:opacity-40 disabled:cursor-not-allowed"
        >
          قبلی
        </button>

        {pageWindow(page, totalPages).map((value) => (
          <button
            key={value}
            type="button"
            onClick={() => onChange(value)}
            aria-current={value === page ? "page" : undefined}
            className={`min-w-9 px-2 py-1.5 rounded-lg border text-sm ${
              value === page
                ? "bg-yellow-400 border-yellow-400 text-neutral-950 font-semibold"
                : "border-neutral-800 text-neutral-300 hover:bg-neutral-800"
            }`}
          >
            {toPersianDigits(value)}
          </button>
        ))}

        <button
          type="button"
          onClick={() => onChange(page + 1)}
          disabled={page >= totalPages}
          className="px-3 py-1.5 rounded-lg border border-neutral-800 text-sm text-neutral-300 hover:bg-neutral-800 disabled:opacity-40 disabled:cursor-not-allowed"
        >
          بعدی
        </button>
      </div>
    </div>
  );
}
