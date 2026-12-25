export interface PublishedRoomSubtitle {
  id: string;
  sequenceNumber: number;
  text: string;
  sourceLanguageCode: string;
  createdAt: string;
  participantId: string;
  participantName: string;
  translations: Array<{
    targetLanguageCode: string;
    translatedText: string;
  }>;
}

export type RoomEvent =
  | { type: "subtitle"; data: PublishedRoomSubtitle }
  | {
      type: "room-completed";
      data: { roomId: string; status: "COMPLETED" };
    };

type Listener = (event: RoomEvent) => void;

export class RoomPublisher {
  private readonly listeners = new Map<string, Set<Listener>>();

  subscribe(roomId: string, listener: Listener): () => void {
    let roomListeners = this.listeners.get(roomId);
    if (!roomListeners) {
      roomListeners = new Set();
      this.listeners.set(roomId, roomListeners);
    }

    roomListeners.add(listener);
    return () => {
      roomListeners?.delete(listener);
      if (roomListeners?.size === 0) {
        this.listeners.delete(roomId);
      }
    };
  }

  publishSubtitle(roomId: string, data: PublishedRoomSubtitle): void {
    this.publish(roomId, { type: "subtitle", data });
  }

  publishCompleted(roomId: string): void {
    this.publish(roomId, {
      type: "room-completed",
      data: { roomId, status: "COMPLETED" },
    });
  }

  private publish(roomId: string, event: RoomEvent): void {
    for (const listener of [...(this.listeners.get(roomId) ?? [])]) {
      listener(event);
    }
  }
}

export const roomPublisher = new RoomPublisher();
