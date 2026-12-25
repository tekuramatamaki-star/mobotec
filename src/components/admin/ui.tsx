"use client";

/**
 * Shared admin UI primitives (Black & Yellow theme, RTL-first).
 *
 * Used by the media library, categories, brands and products pages so every
 * dialog/switch/badge in the panel behaves and looks the same.
 */
import { useEffect, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

import { toPersianDigits } from "@/lib/persian";

// ---------------------------------------------------------------------------
// Modal
// ---------------------------------------------------------------------------

const MODAL_WIDTHS = {
  md: "max-w-lg",
  lg: "max-w-2xl",
  xl: "max-w-4xl",
  "2xl": "max-w-5xl",
} as const;

/**
 * Stack of currently-open modals (bottom → top). Only the topmost entry
 * reacts to Escape, so closing an elevated overlay (e.g. the Media Picker)
 * never also dismisses the form modal stacked beneath it.
 */
const openModalStack: object[] = [];

/** No-op store subscription for the hydration check below. */
function emptySubscribe() {
  return () => {};
}

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  size?: keyof typeof MODAL_WIDTHS;
  /**
   * Tall dialog layout for long forms (e.g. the content/block editor):
   * sticky header + sticky footer with an internally scrolling body,
   * capped at `max-h-[90vh]` so the actions never scroll out of reach.
   */
  tall?: boolean;
  /**
   * Render through `createPortal(..., document.body)` so no parent stacking
   * context (another modal, drawer or transformed ancestor) can trap it.
   */
  portal?: boolean;
  /**
   * Stack at `z-[100]` instead of the standard `z-[60]` — permanently above
   * every other admin modal (used by the Media Picker, which opens on top of
   * product/banner/content forms).
   */
  elevated?: boolean;
}

/**
 * RTL dialog: overlay click / Escape closes it. Rendered inline (no portal)
 * by default — `z-[60]` keeps it above the sidebar drawer (z-50) and its
 * overlay (z-40). Pass `portal` to escape parent stacking contexts entirely
 * and `elevated` to stack at `z-[100]` above every other admin modal.
 */
export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = "md",
  tall = false,
  portal = false,
  elevated = false,
}: ModalProps) {
  // Stable identity for this modal instance in the open-modal stack.
  const [token] = useState<object>(() => ({}));

  // Stack membership: only `open` pushes/pops, so parent re-renders with a
  // fresh inline `onClose` arrow can never reshuffle the stack order.
  useEffect(() => {
    if (!open) return;
    openModalStack.push(token);
    return () => {
      const index = openModalStack.indexOf(token);
      if (index !== -1) openModalStack.splice(index, 1);
    };
  }, [open, token]);

  // Escape listener re-binds on `onClose` identity changes but never
  // touches the stack. Only the topmost modal reacts, so closing an
  // elevated overlay (Media Picker) never also dismisses the modal beneath.
  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      if (openModalStack[openModalStack.length - 1] !== token) return;
      onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, token, onClose]);

  // Hydration-safe client check: server snapshot `false`, client `true`.
  // Portal only after hydration so SSR markup and the first client render
  // stay identical (no mismatch).
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );

  if (!open) return null;

  const dialog = (
    <div
      className={`fixed inset-0 ${elevated ? "z-[100]" : "z-[60]"} flex items-start justify-center overflow-y-auto bg-black/70 p-4 sm:p-6`}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      role="presentation"
    >
      <div
        className={`relative my-6 w-full ${MODAL_WIDTHS[size]} bg-neutral-900 border border-neutral-800 rounded-xl shadow-2xl${
          tall ? " max-h-[90vh] flex flex-col overflow-hidden" : ""
        }`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <div
          className={`flex items-start justify-between gap-4 border-b border-neutral-800 ${
            tall ? "shrink-0 px-5 md:px-6 pt-5 pb-4" : "px-5 pt-5 pb-4"
          }`}
        >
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

        <div className={tall ? "flex-1 overflow-y-auto p-5 md:p-6 space-y-6" : "px-5 py-4"}>
          {children}
        </div>

        {footer ? (
          <div
            className={`border-t border-neutral-800 flex items-center justify-end gap-3 ${
              tall ? "shrink-0 px-5 md:px-6 py-4" : "px-5 py-4"
            }`}
          >
            {footer}
          </div>
        ) : null}
      </div>
    </div>
  );

  if (portal && mounted && typeof document !== "undefined") {
    return createPortal(dialog, document.body);
  }
  return dialog;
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
      <div className="text-sm text-neutral-300 leading-7 whitespace-pre-line">{message}</div>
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
      {hint ? <p className="mt-1 text-sm text-neutral-400">{hint}</p> : null}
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
        <span className="text-xs text-neutral-400">
          {`${toPersianDigits(total)} مورد`}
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

        {pageWindow(page, totalPages).at(-1) !== totalPages && (
          <button type="button" onClick={() => onChange(totalPages)} className="min-w-9 px-2 py-1.5 rounded-lg border border-neutral-800 text-sm text-neutral-300 hover:bg-neutral-800">
            …{toPersianDigits(totalPages)}
          </button>
        )}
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
