"use client";

import { useEffect, useState } from "react";

import {
  getSettings,
  updateSettings,
} from "@/entities/setting/api/setting.api";

import type {
  UserSetting,
  UpdateSettingDto,
} from "@/entities/setting/model/setting.types";

import ProfileSettings from "@/features/settings/ui/profile-settings";
import AppearanceSettings from "@/features/settings/ui/appearance-settings";
import SubtitleSettings from "@/features/settings/ui/subtitle-settings";
import DefaultLanguageSettings from "@/features/settings/ui/default-language-settings";

export default function SettingsPage() {
  const [settings, setSettings] = useState<UserSetting | null>(null);
  const [draft, setDraft] = useState<UpdateSettingDto>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;

    getSettings()
      .then((data) => {
        if (active) setSettings(data);
      })
      .catch((err: unknown) => {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Failed to load settings"
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  function updateDraft(data: UpdateSettingDto) {
    setDraft((previous) => ({ ...previous, ...data }));
    setMessage("");
  }

  async function saveChanges(data?: UpdateSettingDto) {
    if (!settings || saving) return;

    const payload = { ...draft, ...data };

    setSaving(true);
    setError("");
    setMessage("");

    try {
      const updated = await updateSettings(payload);
      setSettings(updated);
      setDraft({});
      setMessage("Settings saved successfully.");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to save settings"
      );
      // Giữ lại draft để người dùng có thể thử lưu lại.
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="p-8 text-center text-slate-500">
        Loading settings...
      </div>
    );
  }

  if (!settings) {
    return (
      <div className="p-8 text-center text-red-600">
        {error || "Settings unavailable"}
      </div>
    );
  }

  const current = { ...settings, ...draft };

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-8 md:px-8">
      <div className="mx-auto max-w-3xl space-y-6">
        <div>
          <h1 className="text-3xl font-bold text-slate-900">
            Settings
          </h1>
          <p className="mt-2 text-sm text-slate-500">
            Manage your profile and subtitle preferences.
          </p>
        </div>

        <ProfileSettings
          displayName={current.displayName ?? null}
          email={settings.email}
          disabled={saving}
          onSave={async (name) => {
            await saveChanges({ displayName: name });
          }}
        />

        <section className="space-y-7 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="border-b border-slate-200 pb-4 text-xl font-semibold text-slate-900">
            General
          </h2>

          <AppearanceSettings
            theme={current.theme ?? "system"}
            disabled={saving}
            onChange={(theme) => updateDraft({ theme })}
          />

          <div className="border-t border-slate-100" />

          <SubtitleSettings
            fontSize={current.subtitleFontSize ?? "medium"}
            saveTranscriptHistory={
              current.saveTranscriptHistory ?? true
            }
            disabled={saving}
            onFontSizeChange={(subtitleFontSize) =>
              updateDraft({ subtitleFontSize })
            }
            onHistoryChange={(saveTranscriptHistory) =>
              updateDraft({ saveTranscriptHistory })
            }
          />

          <div className="border-t border-slate-100" />

          <DefaultLanguageSettings
            sourceLanguage={
              current.defaultSourceLanguageCode ?? null
            }
            targetLanguages={
              current.defaultTargetLanguageCodes ?? []
            }
            interfaceLanguage={current.interfaceLanguage ?? "vi"}
            disabled={saving}
            onChange={updateDraft}
          />

          <div className="border-t border-slate-100 pt-5">
            <button
              type="button"
              disabled={saving || Object.keys(draft).length === 0}
              onClick={() => void saveChanges()}
              className="w-full rounded-xl bg-violet-600 px-5 py-3 font-semibold text-white transition hover:bg-violet-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving ? "Saving..." : "Save Changes"}
            </button>
          </div>
        </section>

        {error && (
          <p role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-600">
            {error}
          </p>
        )}

        {message && (
          <p role="status" className="rounded-xl bg-green-50 p-4 text-sm text-green-700">
            {message}
          </p>
        )}
      </div>
    </main>
  );
}