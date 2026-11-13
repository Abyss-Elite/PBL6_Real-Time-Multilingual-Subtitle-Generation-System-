"use client";

import { useState } from "react";
import Link from "next/link";
import { forgotPassword } from "../api/auth.api";

export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function handleSubmit(
    event: React.FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    try {
      setLoading(true);
      setError("");
      setMessage("");

      const response = await forgotPassword(email);

      setMessage(
        response.message ||
          "Password reset instructions have been sent."
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong"
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {error && (
        <div className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-500">
          {error}
        </div>
      )}

      {message && (
        <div className="rounded-xl bg-green-50 px-4 py-3 text-sm text-green-600">
          {message}
        </div>
      )}

      <div>
        <label className="text-sm font-medium text-slate-700">
          Email address
        </label>

        <input
          type="email"
          placeholder="example@email.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3 text-slate-800 placeholder:text-slate-400 outline-none transition focus:border-[#5B7CFA]"
        />
      </div>

      <button
        type="submit"
        disabled={loading}
        className="w-full rounded-xl bg-[#5B7CFA] py-3 text-sm font-semibold text-white transition hover:opacity-90 disabled:opacity-50"
      >
        {loading ? "Sending..." : "Send reset instructions"}
      </button>

      <div className="text-center text-sm text-slate-500">
        Remember your password?{" "}
        <Link
          href="/login"
          className="font-medium text-[#5B7CFA] hover:underline"
        >
          Back to sign in
        </Link>
      </div>
    </form>
  );
}