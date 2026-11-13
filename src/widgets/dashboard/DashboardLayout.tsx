"use client";

import type { ReactNode } from "react";
import { Sidebar } from "./Sidebar";

interface DashboardLayoutProps {
  children: ReactNode;
}

export function DashboardLayout({
  children,
}: DashboardLayoutProps) {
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