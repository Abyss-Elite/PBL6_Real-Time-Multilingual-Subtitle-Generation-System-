"use client";

import type { ReactNode } from "react";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Sidebar } from "./Sidebar";
import { getCurrentUser } from "@/features/auth/api/auth.api";
import { clearAuthSession } from "@/lib/api/client";
import { saveCurrentUser } from "@/entities/user/model/useCurrentUser";

interface DashboardLayoutProps {
  children: ReactNode;
}

export function DashboardLayout({
  children,
}: DashboardLayoutProps) {
  const router = useRouter();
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
      <Sidebar />

      {/* Nội dung chính */}
      <main className="min-h-screen pl-64">
        <div className="min-h-screen px-6 py-8 lg:px-10">
          {children}
        </div>
      </main>
    </div>
  );
}
