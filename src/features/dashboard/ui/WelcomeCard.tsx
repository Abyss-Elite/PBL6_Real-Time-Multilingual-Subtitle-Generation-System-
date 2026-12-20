"use client";

import { translate } from "@/shared/i18n";
import { useAppSettings } from "@/shared/settings/SettingsProvider";

interface WelcomeCardProps {
  name: string;
}

export function WelcomeCard({ name }: WelcomeCardProps) {
  const { preferences } = useAppSettings();
  const t = (key: Parameters<typeof translate>[1]) =>
    translate(preferences.displayLanguage, key);

  return (
    <section className="rounded-2xl bg-[#EEF4FF] p-6 md:p-8">
      <p className="text-sm font-medium text-[#5B7CFA]">
        {t("welcomeBack")}
      </p>

      <h1 className="mt-2 text-2xl font-bold text-slate-800 md:text-3xl">
        {t("goodToSee").replace("{name}", name)} 👋
      </h1>

      <p className="mt-3 max-w-xl text-sm leading-6 text-slate-500">
        {t("welcomeDescription")}
      </p>

      <div className="mt-6">
        <a
          href="/live-subtitles"
          className="inline-flex rounded-xl bg-[#5B7CFA] px-5 py-3 text-sm font-semibold text-white transition hover:opacity-90"
        >
          {t("startLiveSession")}
        </a>
      </div>
    </section>
  );
}