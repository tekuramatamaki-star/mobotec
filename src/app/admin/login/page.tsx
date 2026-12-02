/**
 * Admin Login Route — /admin/login
 *
 * Server component: exports page metadata (the admin login must never be
 * indexed by search engines) and renders the client form.
 */
import type { Metadata } from "next";

import { LoginForm } from "./login-form";

export const metadata: Metadata = {
  title: "موبوتک | پنل مدیریت",
  robots: { index: false, follow: false },
};

export default function LoginPage() {
  return (
    <div className="min-h-screen bg-neutral-950 flex items-center justify-center p-4">
      <LoginForm />
    </div>
  );
}
