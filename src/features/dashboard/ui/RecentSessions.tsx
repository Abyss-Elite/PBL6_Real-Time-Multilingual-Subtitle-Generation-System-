"use client";

import { translate } from "@/shared/i18n";
import { useAppSettings } from "@/shared/settings/SettingsProvider";

interface Session {
  id: string;
  sourceLanguage: string;
  targetLanguage: string;
  date: string;
  duration: string;
}

interface RecentSessionsProps {
  sessions: Session[];
  loading?: boolean;
}

export function RecentSessions({
  sessions,
  loading = false,
}: RecentSessionsProps) {
  const { preferences } = useAppSettings();
  const t = (key: Parameters<typeof translate>[1]) =>
    translate(preferences.displayLanguage, key);

  return (
    <section className="rounded-2xl border border-slate-100 bg-white p-6 shadow-sm">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-bold text-slate-800">
            {t("recentSessions")}
          </h2>

          <p className="mt-1 text-sm text-slate-500">
            {t("latestSubtitleSessions")}
          </p>
        </div>

        <a
          href="/transcript-history"
          className="text-sm font-medium text-[#5B7CFA] hover:underline"
        >
          {t("viewAll")}
        </a>
      </div>

      <div className="mt-5 space-y-3">
        {loading ? (
          <div className="rounded-xl bg-slate-50 p-6 text-center text-sm text-slate-400" aria-busy="true">
            Loading sessions…
          </div>
        ) : sessions.length === 0 ? (
          <div className="rounded-xl bg-slate-50 p-6 text-center text-sm text-slate-400">
            {t("noSessionsYet")}
          </div>
        ) : (
          sessions.map((session) => (
            <div
              key={session.id}
              className="flex items-center justify-between rounded-xl border border-slate-100 p-4 transition hover:bg-slate-50 hover:text-slate-900 dark:hover:bg-slate-800 dark:hover:text-slate-100"
            >
              <div className="flex items-center gap-4">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EEF4FF]">
                  🎧
                </div>

                <div>
                  <p className="text-sm font-semibold text-slate-700">
                    {session.sourceLanguage} → {session.targetLanguage}
                  </p>

                  <p className="mt-1 text-xs text-slate-400">
                    {session.date}
                  </p>
                </div>
              </div>

              <span className="text-sm text-slate-500">
                {session.duration}
              </span>
            </div>
          ))
        )}
      </div>
    </section>
  );
}
