"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AuthLayout } from "@/widgets/auth/AuthLayout";
import { resetPassword } from "@/features/auth/api/auth.api";

function ResetPasswordContent() {
  const params = useSearchParams();
  const router = useRouter();
  const token = params.get("token");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setMessage("");
    if (!token) { setError("This reset link is missing its token."); return; }
    if (password !== confirmation) { setError("Passwords do not match."); return; }
    try {
      setLoading(true);
      const result = await resetPassword(token, password);
      setMessage(result.message);
      window.setTimeout(() => router.push("/login"), 1500);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to reset password."); }
    finally { setLoading(false); }
  }

  return <AuthLayout title="Choose a new password" subtitle="Reset links expire after 15 minutes.">
    <form onSubmit={submit} className="space-y-4">
      {error && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-600">{error}</p>}
      {message && <p role="status" className="rounded-xl bg-green-50 px-4 py-3 text-sm text-green-700">{message}</p>}
      <label className="block text-sm font-medium text-slate-700">New password<input type="password" required minLength={8} autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3" /></label>
      <label className="block text-sm font-medium text-slate-700">Confirm password<input type="password" required minLength={8} autoComplete="new-password" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3" /></label>
      <button disabled={loading || !token} className="w-full rounded-xl bg-[#5B7CFA] py-3 text-sm font-semibold text-white disabled:opacity-50">{loading ? "Resetting…" : "Reset password"}</button>
      <Link href="/login" className="block text-center text-sm text-[#5B7CFA] hover:underline">Back to sign in</Link>
    </form>
  </AuthLayout>;
}

export default function ResetPasswordPage() {
  return <Suspense fallback={<p className="p-8 text-center">Loading…</p>}><ResetPasswordContent /></Suspense>;
}
