"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useCurrentUser } from "@/entities/user/model/useCurrentUser";
import { DashboardLayout } from "@/widgets/dashboard/DashboardLayout";
import { WelcomeCard } from "@/features/dashboard/ui/WelcomeCard";
import { StatsCard } from "@/features/dashboard/ui/StatsCard";
import { RecentSessions } from "@/features/dashboard/ui/RecentSessions";
import { getTranscriptHistory, type HistoryItem } from "@/features/transcript/api/transcript-history.api";
import { translate } from "@/shared/i18n";
import { useAppSettings } from "@/shared/settings/SettingsProvider";
import { Captions, Globe, Headphones } from "lucide-react";

function formatDuration(seconds: number | null, language: string) {
  if (seconds === null) return "—";
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;
  if (language === "vi") return minutes ? `${minutes} phút` : `${remainingSeconds} giây`;
  if (language === "ja") return minutes ? `${minutes} 分` : `${remainingSeconds} 秒`;
  return minutes ? `${minutes} min` : `${remainingSeconds} sec`;
}

export default function DashboardPage() {
  const user = useCurrentUser();
  const { preferences } = useAppSettings();
  const [sessions, setSessions] = useState<HistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const t = (key: Parameters<typeof translate>[1]) =>
    translate(preferences.displayLanguage, key);

  const refreshSessions = useCallback(async () => {
    try {
      const history = await getTranscriptHistory();
      setSessions(history);
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load dashboard data");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshSessions();
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void refreshSessions();
    }, 15_000);
    const handleFocus = () => void refreshSessions();
    window.addEventListener("focus", handleFocus);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", handleFocus);
    };
  }, [refreshSessions]);

  const languageCount = useMemo(() => {
    const codes = new Set<string>();
    for (const session of sessions) {
      if (session.sourceLanguage?.code) codes.add(session.sourceLanguage.code);
      session.targetLanguages.forEach((language) => codes.add(language.code));
    }
    return codes.size;
  }, [sessions]);

  const totalSeconds = sessions.reduce((total, session) => total + (session.durationSeconds ?? 0), 0);
  const recentSessions = sessions.slice(0, 5).map((session) => ({
    id: session.id,
    sourceLanguage: session.sourceLanguage?.name || "—",
    targetLanguage: session.targetLanguages.map((language) => language.name).join(", ") || "—",
    date: new Intl.DateTimeFormat(preferences.displayLanguage, {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(session.startedAt || session.createdAt)),
    duration: formatDuration(session.durationSeconds, preferences.displayLanguage),
  }));

  return (
    <DashboardLayout>
      <div className="mx-auto max-w-6xl">
        <div className="mb-8">
          <p className="text-sm text-slate-400">{t("dashboard")}</p>
          <h1 className="mt-1 text-2xl font-bold text-slate-800">{t("dashboardHeading")}</h1>
        </div>

        <WelcomeCard name={user?.displayName || "User"} />

        <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3" aria-busy={loading}>
          <StatsCard title={t("totalSessions")} value={loading ? "…" : sessions.length} description={t("subtitleSessionsCreated")} icon={Captions} />
          <StatsCard title={t("languagesUsed")} value={loading ? "…" : languageCount} description={t("languagesInSessions")} icon={Globe} />
          <StatsCard title={t("listeningTime")} value={loading ? "…" : formatDuration(totalSeconds, preferences.displayLanguage)} description={t("totalTimeSpent")} icon={Headphones} />
        </div>

        {error && <p role="alert" className="mt-5 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-600">{error}</p>}
        <div className="mt-6">
          <RecentSessions sessions={recentSessions} loading={loading} />
        </div>
      </div>
    </DashboardLayout>
  );
}
