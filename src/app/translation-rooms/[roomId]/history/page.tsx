import { DashboardLayout } from "@/widgets/dashboard/DashboardLayout";
import RoomHistoryPage from "@/widgets/translation-room/room-history-page";

export const instant = false;

export default async function Page({
  params,
}: {
  params: Promise<{ roomId: string }>;
}) {
  const { roomId } = await params;
  return (
    <DashboardLayout>
      <RoomHistoryPage roomId={roomId} />
    </DashboardLayout>
  );
}
