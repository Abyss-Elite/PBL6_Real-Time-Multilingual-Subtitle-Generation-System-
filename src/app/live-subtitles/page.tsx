"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import LiveSubtitlePage from "@/widgets/live-subtitle/live-subtitle-page";
import { DashboardLayout } from "@/widgets/dashboard/DashboardLayout";

export default function Page() {
  const [hasSession, setHasSession] = useState<boolean | null>(null);
  useEffect(() => {
    const hasToken = Boolean(localStorage.getItem("accessToken"));
    queueMicrotask(() => setHasSession(hasToken));
  }, []);
  if (hasSession === null) return <main className="min-h-screen bg-[#F7F9FF]" aria-busy="true" />;
  if (!hasSession) return <main className="min-h-screen bg-[#F7F9FF] px-4 py-5 sm:px-6 sm:py-8 lg:px-10"><div className="mx-auto max-w-6xl"><Link href="/" className="mb-5 inline-flex items-center gap-2 text-sm font-semibold text-[#5875ef]">← AbyssLive</Link><LiveSubtitlePage /></div></main>;
  return <DashboardLayout><LiveSubtitlePage /></DashboardLayout>;
}
