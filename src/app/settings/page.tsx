"use client";

import { startTransition, useEffect, useState } from "react";
import Link from "next/link";
import { useCurrentUser } from "@/entities/user/model/useCurrentUser";
import { DashboardLayout } from "@/widgets/dashboard/DashboardLayout";
import { translate } from "@/shared/i18n";
import {
  DEFAULT_PREFERENCES,
  useAppSettings,
  type AppPreferences,
} from "@/shared/settings/SettingsProvider";

export default function SettingsPage() {
  const user = useCurrentUser();
  const { preferences, savePreferences } = useAppSettings();
  const [draft, setDraft] = useState<AppPreferences>(DEFAULT_PREFERENCES);
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState("");

  const t = (key: Parameters<typeof translate>[1]) =>
    translate(preferences.displayLanguage, key);

  useEffect(() => {
    startTransition(() => setDraft(preferences));
  }, [preferences]);

  function updateDraft<Key extends keyof AppPreferences>(
    key: Key,
    value: AppPreferences[Key],
  ) {
    setDraft((current) => ({ ...current, [key]: value }));
    setSaved(false);
    setSaveError("");
  }

  function handleSave() {
    try {
      savePreferences(draft);
      setSaved(true);
      setSaveError("");

      window.setTimeout(() => setSaved(false), 2500);
    } catch (error) {
      console.error("Unable to save settings:", error);
      setSaveError(t("settingsSaveFailed"));
      setSaved(false);
    }
  }

  return (
    <DashboardLayout>
      <div className="mx-auto max-w-5xl">
        <div className="mb-8">
          <p className="text-sm text-slate-400">{t("preferences")}</p>
          <h1 className="mt-1 text-2xl font-bold text-slate-800">
            {t("settings")}
          </h1>
          <p className="mt-2 text-sm text-slate-500">
            {t("customizeExperience")}
          </p>
        </div>

        <div className="space-y-6">
          <section className="rounded-2xl border border-slate-100 bg-white p-6 shadow-sm">
            <h2 className="text-base font-bold text-slate-800">
              {t("myProfile")}
            </h2>
            <div className="mt-5 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-4">
                <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[#EEF4FF] text-lg font-bold text-[#5B7CFA]">
                  {(user?.displayName || "U").charAt(0).toUpperCase()}
                </div>
                <div>
                  <p className="font-semibold text-slate-800">
                    {user?.displayName || "User"}
                  </p>
                  <p className="mt-1 text-sm text-slate-400">
                    {user?.email || t("noEmail")}
                  </p>
                </div>
              </div>
              <Link
                href="/profile"
                className="rounded-xl border border-[#DCE4FF] px-4 py-2 text-sm font-medium text-[#5B7CFA] transition hover:bg-[#EEF4FF]"
              >
                {t("editProfile")}
              </Link>
            </div>
          </section>

          <section className="rounded-2xl border border-slate-100 bg-white p-6 shadow-sm">
            <h2 className="text-base font-bold text-slate-800">
              {t("appearance")}
            </h2>
            <div className="mt-5 grid gap-8 md:grid-cols-2">
              <div>
                <p className="text-sm font-medium text-slate-700">
                  {t("theme")}
                </p>
                <div className="mt-3 space-y-3">
                  {(["light", "dark"] as const).map((theme) => (
                    <label
                      key={theme}
                      className="flex cursor-pointer items-center gap-3 text-sm text-slate-600"
                    >
                      <input
                        type="radio"
                        name="theme"
                        value={theme}
                        checked={draft.theme === theme}
                        onChange={() => updateDraft("theme", theme)}
                        className="accent-[#5B7CFA]"
                      />
                      {t(theme)}
                    </label>
                  ))}
                </div>
              </div>

              {/* <div>
                <label
                  htmlFor="subtitle-font-size"
                  className="text-sm font-medium text-slate-700"
                >
                  {t("subtitle")}
                </label>
                <select
                  id="subtitle-font-size"
                  value={draft.fontSize}
                  onChange={(event) =>
                    updateDraft("fontSize", event.target.value)
                  }
                  className="ml-4 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 outline-none focus:border-[#5B7CFA]"
                >
                  <option value="16">16 px</option>
                  <option value="20">20 px</option>
                  <option value="24">24 px</option>
                  <option value="28">28 px</option>
                </select>

                <div className="mt-4 space-y-4">
                  <Toggle
                    label={t("showSourceSubtitle")}
                    checked={draft.showSource}
                    onChange={(checked) => updateDraft("showSource", checked)}
                  />
                  <Toggle
                    label={t("showTranslatedSubtitle")}
                    checked={draft.showTranslated}
                    onChange={(checked) =>
                      updateDraft("showTranslated", checked)
                    }
                  />
                  <Toggle
                    label={t("autoScrollLatest")}
                    checked={draft.autoScroll}
                    onChange={(checked) => updateDraft("autoScroll", checked)}
                  />
                </div>
              </div> */}
            </div>
          </section>

          <section className="rounded-2xl border border-slate-100 bg-white p-6 shadow-sm">
            <h2 className="text-base font-bold text-slate-800">
              {t("translation")}
            </h2>
            <div className="mt-5 grid gap-5 md:grid-cols-3">
              <LanguageSelect
                id="display-language"
                label={t("displayLanguage")}
                value={draft.displayLanguage}
                onChange={(value) => {
                  if (value === "vi" || value === "en" || value === "ja") {
                    updateDraft("displayLanguage", value);
                  }
                }}
                options={[
                  ["vi", "Tiếng Việt"],
                  ["en", "English"],
                  ["ja", "日本語"],
                ]}
              />
              {/* <LanguageSelect
                id="source-language"
                label={t("defaultSourceLanguage")}
                value={draft.sourceLanguage}
                onChange={(value) => updateDraft("sourceLanguage", value)}
                options={[
                  ["Vietnamese", "Vietnamese"],
                  ["English", "English"],
                  ["Japanese", "Japanese"],
                  ["Korean", "Korean"],
                ]}
              /> */}
              {/* <LanguageSelect
                id="target-language"
                label={t("defaultTargetLanguage")}
                value={draft.targetLanguage}
                onChange={(value) => updateDraft("targetLanguage", value)}
                options={[
                  ["English", "English"],
                  ["Vietnamese", "Vietnamese"],
                  ["Japanese", "Japanese"],
                  ["Korean", "Korean"],
                ]}
              /> */}
            </div>
          </section>

          <div className="flex items-center justify-end gap-4">
            {saved && (
              <span role="status" className="text-sm text-green-600">
                {t("settingsSaved")}
              </span>
            )}
            {saveError && (
              <span role="alert" className="text-sm text-red-600">
                {saveError}
              </span>
            )}
            <button
              type="button"
              onClick={handleSave}
              className="rounded-xl bg-[#5B7CFA] px-5 py-3 text-sm font-semibold text-white transition hover:opacity-90"
            >
              {t("saveChanges")}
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
  onChange: (checked: boolean) => void;
}

function Toggle({ label, checked, onChange }: ToggleProps) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-4">
      <span className="text-sm text-slate-500">{label}</span>
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="h-4 w-4 accent-[#5B7CFA]"
      />
    </label>
  );
}

interface LanguageSelectProps {
  id: string;
  label: string;
  value: string;
  options: Array<[string, string]>;
  onChange: (value: string) => void;
}

function LanguageSelect({
  id,
  label,
  value,
  options,
  onChange,
}: LanguageSelectProps) {
  return (
    <div>
      <label htmlFor={id} className="text-sm font-medium text-slate-700">
        {label}
      </label>
      <select
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700 outline-none focus:border-[#5B7CFA]"
      >
        {options.map(([optionValue, optionLabel]) => (
          <option key={optionValue} value={optionValue}>
            {optionLabel}
          </option>
        ))}
      </select>
    </div>
  );
}
