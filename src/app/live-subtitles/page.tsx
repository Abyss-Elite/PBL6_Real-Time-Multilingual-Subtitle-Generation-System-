import LiveSubtitlePage from "@/widgets/live-subtitle/live-subtitle-page";
import { DashboardLayout } from "@/widgets/dashboard/DashboardLayout";

export default function Page() {
  return (
    <DashboardLayout>
      <LiveSubtitlePage />
    </DashboardLayout>
  );
}