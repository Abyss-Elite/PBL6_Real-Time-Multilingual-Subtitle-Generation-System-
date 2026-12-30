"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { login } from "../api/auth.api";
import { AUTH_SESSION_CHANGED_EVENT } from "@/lib/api/client";

export function LoginForm() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const registrationNotice = sessionStorage.getItem("registrationNotice");
    if (registrationNotice) {
      setNotice(registrationNotice);
      sessionStorage.removeItem("registrationNotice");
    }
  }, []);

  async function handleSubmit(
    event: React.FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    try {
      setLoading(true);
      setError("");

      const response = await login({
        email,
        password,
      });

      const { accessToken, refreshToken, user } = response.data;

      localStorage.setItem("accessToken", accessToken);
      localStorage.setItem("refreshToken", refreshToken);
      localStorage.setItem("user", JSON.stringify(user));
      window.dispatchEvent(new Event(AUTH_SESSION_CHANGED_EVENT));

      router.push("/dashboard");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Login failed"
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {notice && <div role="status" className="rounded-xl bg-green-50 px-4 py-3 text-sm text-green-700">{notice}</div>}
      {error && (
        <div className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-500">
          {error}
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

      <div>
        <div className="flex justify-between">
          <label className="text-sm font-medium text-slate-700">
            Password
          </label>

          <Link
            href="/forgot-password"
            className="text-xs text-[#5B7CFA] hover:underline"
          >
            Forgot password?
          </Link>
        </div>

        <input
            type="password"
            placeholder="Enter your password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3 text-slate-800 placeholder:text-slate-400 outline-none transition focus:border-[#5B7CFA]"
        />
      </div>

      <button
        type="submit"
        disabled={loading}
        className="w-full rounded-xl bg-[#5B7CFA] py-3 text-sm font-semibold text-white transition hover:opacity-90 disabled:opacity-50"
      >
        {loading ? "Signing in..." : "Sign in"}
      </button>

      <div className="text-center text-sm text-slate-500">
        Don&apos;t have an account?{" "}
        <Link
          href="/register"
          className="font-medium text-[#5B7CFA] hover:underline"
        >
          Create an account
        </Link>
      </div>
    </form>
  );
}
