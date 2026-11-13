"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

const menuItems = [
  {
    label: "Dashboard",
    href: "/dashboard",
    icon: "⌂",
  },
  {
    label: "Live Subtitles",
    href: "/live",
    icon: "◉",
  },
  {
    label: "Transcript History",
    href: "/transcript-history",
    icon: "◷",
  },
  {
    label: "Settings",
    href: "/settings",
    icon: "⚙",
  },
];

export function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();

  function handleLogout() {
    localStorage.removeItem("accessToken");
    localStorage.removeItem("refreshToken");
    localStorage.removeItem("user");

    router.push("/login");
  }

  return (
    <aside className="fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-[#DDE6F7] bg-[#EEF4FF] px-5 py-6">
      {/* Logo */}
      <Link
        href="/dashboard"
        className="flex items-center gap-3 px-3"
      >
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#5B7CFA] text-lg font-bold text-white shadow-sm">
          〰
        </div>

        <div>
          <p className="text-lg font-bold text-[#5B7CFA]">
            AbyssLive
          </p>

          <p className="text-xs text-slate-400">
            Learn through language
          </p>
        </div>
      </Link>

      {/* Menu */}
      <div className="mt-14">
        <p className="px-3 text-xs font-semibold uppercase tracking-wide text-slate-400">
          Menu
        </p>

        <nav className="mt-4 flex flex-col gap-2">
          {menuItems.map((item) => {
            const isActive =
              pathname === item.href ||
              pathname.startsWith(`${item.href}/`);

            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium transition ${
                  isActive
                    ? "border border-slate-100 bg-white text-[#5B7CFA] shadow-sm"
                    : "text-slate-500 hover:bg-white/70 hover:text-[#5B7CFA]"
                }`}
              >
                <span
                  className={`flex h-9 w-9 items-center justify-center rounded-xl text-base ${
                    isActive
                      ? "bg-[#EEF4FF] text-[#5B7CFA]"
                      : "bg-white/60 text-slate-400"
                  }`}
                >
                  {item.icon}
                </span>

                <span>{item.label}</span>

                {isActive && (
                  <span className="ml-auto h-2 w-2 rounded-full bg-[#5B7CFA]" />
                )}
              </Link>
            );
          })}
        </nav>
      </div>

      {/* Bottom */}
      <div className="mt-auto">
        <div className="mb-4 rounded-xl border border-white/60 bg-white/70 px-4 py-3">
          <p className="text-xs font-medium text-[#5B7CFA]">
            AbyssLive
          </p>

          <p className="mt-1 text-xs text-slate-400">
            Real-time multilingual subtitles
          </p>
        </div>

        <button
          onClick={handleLogout}
          className="flex w-full items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium text-slate-500 transition hover:bg-red-50 hover:text-red-500"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/60">
            ⇥
          </span>

          Logout
        </button>
      </div>
    </aside>
  );
}