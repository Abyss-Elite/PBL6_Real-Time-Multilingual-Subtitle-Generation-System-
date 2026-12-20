"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AuthLayout } from "@/widgets/auth/AuthLayout";
import { verifyEmail } from "@/features/auth/api/auth.api";

function VerifyEmailContent() {
  const params = useSearchParams();
  const token = params.get("token");
  const [status, setStatus] = useState("Verifying your email…");
  const [verified, setVerified] = useState(false);

  useEffect(() => {
    if (!token) { setStatus("This verification link is missing its token."); return; }
    let active = true;
    verifyEmail(token)
      .then((result) => { if (active) { setStatus(result.message); setVerified(true); } })
      .catch((error: unknown) => { if (active) setStatus(error instanceof Error ? error.message : "Email verification failed."); });
    return () => { active = false; };
  }, [token]);

  return <AuthLayout title="Verify your email" subtitle="Activate your account to continue.">
    <p role="status" className="text-sm text-slate-600">{status}</p>
    {verified && <Link href="/login" className="mt-6 inline-block text-sm font-medium text-[#5B7CFA] hover:underline">Go to sign in</Link>}
  </AuthLayout>;
}

export default function VerifyEmailPage() {
  return <Suspense fallback={<p className="p-8 text-center">Loading…</p>}><VerifyEmailContent /></Suspense>;
}
