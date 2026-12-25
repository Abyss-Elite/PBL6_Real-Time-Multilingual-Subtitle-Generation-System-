"use client";

import type { ReactNode } from "react";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Sidebar } from "./Sidebar";
import { getCurrentUser } from "@/features/auth/api/auth.api";
import { clearAuthSession } from "@/lib/api/client";
import { saveCurrentUser } from "@/entities/user/model/useCurrentUser";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { translate, type TranslationKey } from "@/shared/i18n";
import { useAppSettings } from "@/shared/settings/SettingsProvider";
import { useCurrentUser } from "@/entities/user/model/useCurrentUser";

interface DashboardLayoutProps {
  children: ReactNode;
}

export function DashboardLayout({
  children,
}: DashboardLayoutProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { preferences } = useAppSettings();
  const currentUser = useCurrentUser();
  const t = (key: TranslationKey) => translate(preferences.displayLanguage, key);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;
    const refreshUser = () => getCurrentUser()
      .then(({ data }) => { saveCurrentUser(data); if (active) setReady(true); })
      .catch(() => { clearAuthSession(); router.replace("/login"); });
    void refreshUser();
    const handleExpired = () => router.replace("/login");
    const handleFocus = () => { void refreshUser(); };
    window.addEventListener("authSessionExpired", handleExpired);
    window.addEventListener("focus", handleFocus);
    return () => {
      active = false;
      window.removeEventListener("authSessionExpired", handleExpired);
      window.removeEventListener("focus", handleFocus);
    };
  }, [router]);

  if (!ready) return <div className="min-h-screen bg-[#F7F9FF]" aria-busy="true" />;

  return (
    <div className="min-h-screen bg-[#F7F9FF]">
      {/* Sidebar cố định */}
      <div className="hidden md:block"><Sidebar /></div>

      {/* Nội dung chính */}
      <main className="min-h-screen min-w-0 md:pl-64">
        <div className="min-h-screen min-w-0 px-4 py-5 sm:px-6 sm:py-8 lg:px-10">
          <nav aria-label={t("menu")} className="mb-5 flex gap-2 overflow-x-auto rounded-xl border border-slate-200 bg-white p-2 shadow-sm dark:border-slate-700 dark:bg-slate-900 md:hidden">
            {([
              ["dashboard", "/dashboard"],
              ["liveSubtitles", "/live-subtitles"],
              ["translation", "/audio-translation"],
              ["transcriptHistory", "/transcript-history"],
              ["vocabularyNotebook", "/vocabulary"],
              ["settings", "/settings"],
              ...(currentUser?.role === "ADMIN" ? [["User management", "/user-management"]] as const : []),
            ] as const).map(([label, href]) => {
              const active = pathname === href || pathname.startsWith(`${href}/`);
              return <Link key={href} href={href} aria-current={active ? "page" : undefined} className={`shrink-0 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${active ? "bg-[#DCEEFF] text-[#3158B8] dark:bg-slate-700 dark:text-violet-200" : "text-slate-600 hover:bg-[#DCEEFF] hover:text-[#3158B8] dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"}`}>{label === "User management" ? label : t(label)}</Link>;
            })}
          </nav>
          {children}
        </div>
      </main>
    </div>
  );
}
