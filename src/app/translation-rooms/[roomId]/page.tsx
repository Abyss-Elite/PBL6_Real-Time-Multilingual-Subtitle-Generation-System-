import { DashboardLayout } from "@/widgets/dashboard/DashboardLayout";
import RoomDetailPage from "@/widgets/translation-room/room-detail-page";

export const instant = false;

export default async function Page({
  params,
}: {
  params: Promise<{ roomId: string }>;
}) {
  const { roomId } = await params;
  return (
    <DashboardLayout>
      <RoomDetailPage roomId={roomId} />
    </DashboardLayout>
  );
}
