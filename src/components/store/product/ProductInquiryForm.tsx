/* eslint-disable react-hooks/set-state-in-effect */
"use client";

/**
 * ProductInquiryForm — Public inquiry form for product detail page.
 *
 * Submits customerName, customerPhone (validated with Iranian mobile format),
 * message, and productId to POST /api/inquiries.
 * Shows clear Persian success/error feedback.
 */
import { useState } from "react";
import { Phone, Send, Mail, X } from "lucide-react";

import { isValidIranianMobile } from "@/lib/persian";

interface ProductInquiryFormProps {
  product: {
    id: string;
    name: string;
    slug: string;
    sku: string | null;
    price: number | null;
    showPrice: boolean;
  };
}

export default function ProductInquiryForm({
  product,
}: ProductInquiryFormProps) {
  const [open, setOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [message, setMessage] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!customerName.trim()) {
      setError("نام و نام خانوادگی الزامی است");
      return;
    }
    if (!isValidIranianMobile(customerPhone)) {
      setError("شماره تماس نامعتبر است. format: 09xxxxxxxxx");
      return;
    }
    if (!message.trim()) {
      setError("متن پیام الزامی است");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/inquiries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerName: customerName.trim(),
          customerPhone: customerPhone.trim(),
          message: message.trim(),
          productId: product.id,
          inquiryType: "PRODUCT_QUESTION",
        }),
      });

      if (!res.ok) {
        const payload = await res.json().catch(() => ({}));
        throw new Error(payload.error ?? "ثبت درخواست ناموفق بود");
      }

      setSubmitted(true);
      setCustomerName("");
      setCustomerPhone("");
      setMessage("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطا در ثبت درخواست");
    } finally {
      setSubmitting(false);
    }
  };

  if (submitted) {
    return (
      <div className="bg-green-900/20 border border-green-700 rounded-xl p-6">
        <div className="flex items-center gap-3 mb-4">
          <Mail size={24} className="text-green-400" />
          <div>
            <h3 className="text-lg font-bold text-neutral-100">درخواست ثبت شد</h3>
            <p className="text-sm text-green-300">
              درخواست شما با موفقیت ثبت شد و به زودی با شما تماس گرفته می‌شود.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="px-5 py-2 bg-yellow-400 hover:bg-yellow-500 text-neutral-950 font-semibold rounded-lg transition-colors"
        >
        ببندید
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="w-full flex items-center gap-2 px-5 py-3 bg-yellow-400 hover:bg-yellow-500 text-neutral-950 font-semibold rounded-lg transition-colors"
      >
        <Send size={18} />
        ثبت درخواست استعلام / مشاوره خرید
      </button>

      {open && (
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5 shadow-xl">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-bold text-neutral-100">ثبت درخواست استعلام</h3>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="p-1.5 text-neutral-500 hover:text-neutral-300"
              aria-label="بستن"
            >
              <X size={20} />
            </button>
          </div>

          {error && (
            <div className="mb-4 p-3 rounded-lg bg-red-900/20 border border-red-800 text-red-400 text-sm">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3">
            <div>
              <label className="block text-sm text-neutral-400 mb-1">
                نام و نام خانوادگی
              </label>
              <input
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="نام و نام خانوادگی خود را وارد کنید"
                className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400"
                required
              />
            </div>

            <div>
              <label className="block text-sm text-neutral-400 mb-1">
                شماره تماس
              </label>
              <input
                type="tel"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="۰۹۱۲۳۴۵۶۷۸۹"
                className="w-full bg-neutral-950 border border-neutral-700 rounded-lg pr-3 pl-3 py-2 text-sm text-neutral-100 dir-ltr focus:outline-none focus:border-yellow-400"
                required
              />
              <p className="text-xs text-neutral-500 mt-1">
                فرمت: ۰۹۱۲۳۴۵۶۷۸۹
              </p>
            </div>

            <div>
              <label className="block text-sm text-neutral-400 mb-1">
                پیام شما
              </label>
              <textarea
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="پیام یا سوال خود را بنویسید..."
                rows={4}
                className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400"
                required
              />
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2 bg-yellow-400 hover:bg-yellow-500 text-neutral-950 font-semibold rounded-lg disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >
                {submitting ? "در حال ثبت..." : "ثبت درخواست"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
