"use client";

import { useCurrentUser } from "@/entities/user/model/useCurrentUser";
import { DashboardLayout } from "@/widgets/dashboard/DashboardLayout";
import { WelcomeCard } from "@/features/dashboard/ui/WelcomeCard";
import { StatsCard } from "@/features/dashboard/ui/StatsCard";
import { RecentSessions } from "@/features/dashboard/ui/RecentSessions";

const sampleSessions = [
  {
    id: "1",
    sourceLanguage: "English",
    targetLanguage: "Vietnamese",
    date: "Today, 10:30 AM",
    duration: "12 min",
  },
  {
    id: "2",
    sourceLanguage: "Japanese",
    targetLanguage: "English",
    date: "Yesterday, 3:45 PM",
    duration: "24 min",
  },
];

export default function DashboardPage() {
  const user = useCurrentUser();
  console.log("Current user in DashboardPage:", user);
  const name = user?.displayName || "User";

  return (
    <DashboardLayout>
      <div className="mx-auto max-w-6xl">
        <div className="mb-8">
          <p className="text-sm text-slate-400">Dashboard</p>
          <h1 className="mt-1 text-2xl font-bold text-slate-800">
            Your learning space
          </h1>
        </div>

        <WelcomeCard name={name} />

        <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          <StatsCard
            title="Total sessions"
            value={sampleSessions.length}
            description="Subtitle sessions created"
            icon="🎙️"
          />

          <StatsCard
            title="Languages used"
            value="3"
            description="Languages in your sessions"
            icon="🌐"
          />

          <StatsCard
            title="Listening time"
            value="36 min"
            description="Total time spent learning"
            icon="⏱️"
          />
        </div>

        <div className="mt-6">
          <RecentSessions sessions={sampleSessions} />
        </div>
      </div>
    </DashboardLayout>
  );
}