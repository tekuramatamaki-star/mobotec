"use client";

/**
 * ContactInquiryForm — General inquiry form on `/contact`.
 * Submits to public `POST /api/inquiries` (zod-validated server side) with
 * Persian inline validation + Iranian mobile normalization (AGENTS.md §7).
 */
import { useState } from "react";
import { Send } from "lucide-react";

import { isValidIranianMobile, toEnglishDigits } from "@/lib/persian";

interface ContactInquiryFormProps {
  shopName: string;
}

interface FormState {
  customerName: string;
  customerPhone: string;
  message: string;
  /** Honeypot — hidden field real users never fill; sent to the API. */
  website: string;
}

const EMPTY_FORM: FormState = {
  customerName: "",
  customerPhone: "",
  message: "",
  website: "",
};

export default function ContactInquiryForm({ shopName }: ContactInquiryFormProps) {
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [invalidField, setInvalidField] = useState<keyof FormState | null>(null);

  const setField = (field: keyof FormState, value: string) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    if (!form.customerName.trim()) {
      setInvalidField("customerName");
      setError("نام و نام خانوادگی الزامی است");
      return;
    }
    if (!isValidIranianMobile(form.customerPhone)) {
      setInvalidField("customerPhone");
      setError("شماره تماس معتبر وارد کنید (مثال: ۰۹۱۲۳۴۵۶۷۸۹)");
      return;
    }
    if (!form.message.trim()) {
      setInvalidField("message");
      setError("متن پیام الزامی است");
      return;
    }
    setInvalidField(null);

    setSubmitting(true);
    try {
      const res = await fetch("/api/inquiries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerName: form.customerName.trim(),
          customerPhone: toEnglishDigits(form.customerPhone.trim()),
          message: form.message.trim(),
          inquiryType: "OTHER",
          website: form.website,
        }),
      });

      if (!res.ok) {
        const payload = (await res.json().catch(() => ({}))) as {
          error?: string;
        };
        throw new Error(payload.error ?? "ثبت درخواست ناموفق بود");
      }

      setSubmitted(true);
      setForm(EMPTY_FORM);
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطا در ثبت درخواست");
    } finally {
      setSubmitting(false);
    }
  };

  if (submitted) {
    return (
      <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-6">
        <div className="flex items-start gap-3 mb-4">
          <div className="p-2 rounded-lg bg-yellow-400/10 text-yellow-400">
            <Send size={20} />
          </div>
          <div>
            <h3 className="text-lg font-bold text-neutral-100 mb-1">
              درخواست ثبت شد
            </h3>
            <p className="text-sm text-neutral-400">
              درخواست شما با موفقیت ثبت شد و کارشناسان {shopName} به زودی با شما
              تماس می‌گیرند.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setSubmitted(false)}
          className="px-5 py-2 bg-yellow-400 hover:bg-yellow-500 text-neutral-950 font-semibold rounded-lg transition-colors"
        >
          ارسال درخواست جدید
        </button>
      </div>
    );
  }

  return (
    <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-6">
      <h2 className="text-lg font-bold text-neutral-100 mb-1">
        ثبت درخواست استعلام
      </h2>
      <p className="text-sm text-neutral-500 mb-4">
        سؤال یا درخواست خود را ثبت کنید؛ در اولین فرصت پاسخ می‌دهیم.
      </p>

      {error && (
        <div
          id="contact-form-error"
          role="alert"
          className="mb-4 p-3 rounded-lg bg-red-900/20 border border-red-800 text-red-400 text-sm"
        >
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="relative space-y-4" noValidate>
        <div>
          <label htmlFor="contact-name" className="block text-sm text-neutral-400 mb-1">
            نام و نام خانوادگی
          </label>
          <input
            id="contact-name"
            type="text"
            value={form.customerName}
            onChange={(e) => setField("customerName", e.target.value)}
            placeholder="نام و نام خانوادگی خود را وارد کنید"
            autoComplete="name"
            maxLength={200}
            aria-invalid={invalidField === "customerName"}
            aria-describedby={invalidField === "customerName" ? "contact-form-error" : undefined}
            className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400"
            required
          />
        </div>

        <div>
          <label htmlFor="contact-phone" className="block text-sm text-neutral-400 mb-1">
            شماره تماس
          </label>
          <input
            id="contact-phone"
            type="tel"
            inputMode="tel"
            value={form.customerPhone}
            onChange={(e) => setField("customerPhone", e.target.value)}
            placeholder="۰۹۱۲۳۴۵۶۷۸۹"
            autoComplete="tel"
            maxLength={15}
            aria-invalid={invalidField === "customerPhone"}
            aria-describedby={invalidField === "customerPhone" ? "contact-form-error" : undefined}
            className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-100 dir-auto focus:outline-none focus:border-yellow-400"
            required
          />
        </div>

        <div>
          <label htmlFor="contact-message" className="block text-sm text-neutral-400 mb-1">
            پیام شما
          </label>
          <textarea
            id="contact-message"
            value={form.message}
            onChange={(e) => setField("message", e.target.value)}
            placeholder="پیام یا سؤال خود را بنویسید..."
            rows={4}
            maxLength={2000}
            aria-invalid={invalidField === "message"}
            aria-describedby={invalidField === "message" ? "contact-form-error" : undefined}
            className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400"
            required
          />
        </div>

        {/* Honeypot: visually hidden, removed from tab order & a11y tree. */}
        <div className="absolute -left-[9999px] top-auto h-px w-px overflow-hidden" aria-hidden="true">
          <label htmlFor="contact-website">وب‌سایت</label>
          <input
            id="contact-website"
            type="text"
            name="website"
            value={form.website}
            onChange={(e) => setField("website", e.target.value)}
            tabIndex={-1}
            autoComplete="off"
          />
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="inline-flex items-center gap-2 px-5 py-2.5 bg-yellow-400 hover:bg-yellow-500 text-neutral-950 font-semibold rounded-lg transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
        >
          <Send size={16} />
          {submitting ? "در حال ثبت..." : "ثبت درخواست"}
        </button>
      </form>
    </div>
  );
}
