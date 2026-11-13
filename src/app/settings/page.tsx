"use client";

import { useState } from "react";
import Link from "next/link";
import { useCurrentUser } from "@/entities/user/model/useCurrentUser";
import { DashboardLayout } from "@/widgets/dashboard/DashboardLayout";

interface StoredUser {
  id: string;
  email: string;
  displayName: string | null;
}

export default function SettingsPage() {
  const user = useCurrentUser();

  const [theme, setTheme] = useState("light");
  const [fontSize, setFontSize] = useState("24");
  const [showSource, setShowSource] = useState(true);
  const [showTranslated, setShowTranslated] = useState(true);
  const [autoScroll, setAutoScroll] = useState(true);

  const [sourceLanguage, setSourceLanguage] = useState("Vietnamese");
  const [targetLanguage, setTargetLanguage] = useState("English");

  const [saved, setSaved] = useState(false);

  function handleSave() {
    // Tạm thời lưu các tùy chọn ở localStorage.
    localStorage.setItem(
      "subtitleSettings",
      JSON.stringify({
        theme,
        fontSize,
        showSource,
        showTranslated,
        autoScroll,
        sourceLanguage,
        targetLanguage,
      }),
    );

    setSaved(true);

    window.setTimeout(() => {
      setSaved(false);
    }, 2500);
  }

  return (
    <DashboardLayout>
      <div className="mx-auto max-w-5xl">
        {/* Header */}
        <div className="mb-8">
          <p className="text-sm text-slate-400">
            Preferences
          </p>

          <h1 className="mt-1 text-2xl font-bold text-slate-800">
            Settings
          </h1>

          <p className="mt-2 text-sm text-slate-500">
            Customize your AbyssLive experience.
          </p>
        </div>

        <div className="space-y-6">
          {/* Profile */}
          <section className="rounded-2xl border border-slate-100 bg-white p-6 shadow-sm">
            <h2 className="text-base font-bold text-slate-800">
              My profile
            </h2>

            <div className="mt-5 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-4">
                <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[#EEF4FF] text-lg font-bold text-[#5B7CFA]">
                  {(user?.displayName || "U")
                    .charAt(0)
                    .toUpperCase()}
                </div>

                <div>
                  <p className="font-semibold text-slate-800">
                    {user?.displayName || "User"}
                  </p>

                  <p className="mt-1 text-sm text-slate-400">
                    {user?.email || "No email available"}
                  </p>
                </div>
              </div>

              <Link
                href="/profile"
                className="rounded-xl border border-[#DCE4FF] px-4 py-2 text-sm font-medium text-[#5B7CFA] transition hover:bg-[#EEF4FF]"
              >
                Edit profile
              </Link>
            </div>
          </section>

          {/* Appearance & Subtitle */}
          <section className="rounded-2xl border border-slate-100 bg-white p-6 shadow-sm">
            <h2 className="text-base font-bold text-slate-800">
              Appearance
            </h2>

            <div className="mt-5 grid gap-8 md:grid-cols-2">
              {/* Theme */}
              <div>
                <p className="text-sm font-medium text-slate-700">
                  Theme
                </p>

                <div className="mt-3 space-y-3">
                  {[
                    ["light", "Light"],
                    ["dark", "Dark"],
                    ["system", "System"],
                  ].map(([value, label]) => (
                    <label
                      key={value}
                      className="flex cursor-pointer items-center gap-3 text-sm text-slate-600"
                    >
                      <input
                        type="radio"
                        name="theme"
                        value={value}
                        checked={theme === value}
                        onChange={(e) => setTheme(e.target.value)}
                        className="accent-[#5B7CFA]"
                      />

                      {label}
                    </label>
                  ))}
                </div>
              </div>

              {/* Subtitle */}
              <div>
                <div className="flex items-center justify-between">
                  <p className="text-sm font-medium text-slate-700">
                    Subtitle
                  </p>

                  <select
                    value={fontSize}
                    onChange={(e) => setFontSize(e.target.value)}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 outline-none focus:border-[#5B7CFA]"
                  >
                    <option value="16">16 px</option>
                    <option value="20">20 px</option>
                    <option value="24">24 px</option>
                    <option value="28">28 px</option>
                  </select>
                </div>

                <div className="mt-4 space-y-4">
                  <Toggle
                    label="Show source subtitle"
                    checked={showSource}
                    onChange={() => setShowSource(!showSource)}
                  />

                  <Toggle
                    label="Show translated subtitle"
                    checked={showTranslated}
                    onChange={() =>
                      setShowTranslated(!showTranslated)
                    }
                  />

                  <Toggle
                    label="Auto scroll to latest"
                    checked={autoScroll}
                    onChange={() => setAutoScroll(!autoScroll)}
                  />
                </div>
              </div>
            </div>
          </section>

          {/* Language */}
          <section className="rounded-2xl border border-slate-100 bg-white p-6 shadow-sm">
            <h2 className="text-base font-bold text-slate-800">
              Translation
            </h2>

            <div className="mt-5 grid gap-5 md:grid-cols-2">
              <div>
                <label className="text-sm font-medium text-slate-700">
                  Default source language
                </label>

                <select
                  value={sourceLanguage}
                  onChange={(e) =>
                    setSourceLanguage(e.target.value)
                  }
                  className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700 outline-none focus:border-[#5B7CFA]"
                >
                  <option>Vietnamese</option>
                  <option>English</option>
                  <option>Japanese</option>
                  <option>Korean</option>
                </select>
              </div>

              <div>
                <label className="text-sm font-medium text-slate-700">
                  Default target language
                </label>

                <select
                  value={targetLanguage}
                  onChange={(e) =>
                    setTargetLanguage(e.target.value)
                  }
                  className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700 outline-none focus:border-[#5B7CFA]"
                >
                  <option>English</option>
                  <option>Vietnamese</option>
                  <option>Japanese</option>
                  <option>Korean</option>
                </select>
              </div>
            </div>
          </section>

          {/* Save */}
          <div className="flex items-center justify-end gap-4">
            {saved && (
              <span className="text-sm text-green-600">
                Settings saved successfully!
              </span>
            )}

            <button
              onClick={handleSave}
              className="rounded-xl bg-[#5B7CFA] px-5 py-3 text-sm font-semibold text-white transition hover:opacity-90"
            >
              Save changes
            </button>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}

interface ToggleProps {
  label: string;
  checked: boolean;
  onChange: () => void;
}

function Toggle({
  label,
  checked,
  onChange,
}: ToggleProps) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-4">
      <span className="text-sm text-slate-500">
        {label}
      </span>

      <input
        type="checkbox"
        checked={checked}
        onChange={onChange}
        className="h-4 w-4 accent-[#5B7CFA]"
      />
    </label>
  );
}