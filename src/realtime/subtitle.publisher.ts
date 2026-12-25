export interface PublishedSubtitle {
  id: string;
  sequenceNumber: number;
  text: string;
  startMs: number | null;
  endMs: number | null;
  confidence: number | null;
  translations: Array<{
    targetLanguageCode: string;
    translatedText: string;
  }>;
  roomId?: string;
  participantId?: string;
  participantName?: string;
  sourceLanguageCode?: string;
  createdAt?: string;
}

export type SubtitleEvent =
  | { type: "subtitle"; data: PublishedSubtitle }
  | {
      type: "session-completed";
      data: { sessionId: string; status: "COMPLETED" };
    };

type Listener = (event: SubtitleEvent) => void;

export class SubtitlePublisher {
  private readonly listeners = new Map<string, Set<Listener>>();
  private readonly sessionLocks = new Map<string, Promise<void>>();

  subscribe(sessionId: string, listener: Listener): () => void {
    let sessionListeners = this.listeners.get(sessionId);
    if (!sessionListeners) {
      sessionListeners = new Set();
      this.listeners.set(sessionId, sessionListeners);
    }

    sessionListeners.add(listener);

    return () => {
      sessionListeners?.delete(listener);
      if (sessionListeners?.size === 0) {
        this.listeners.delete(sessionId);
      }
    };
  }

  publishSubtitle(sessionId: string, data: PublishedSubtitle): void {
    this.publish(sessionId, { type: "subtitle", data });
  }

  publishCompleted(sessionId: string): void {
    this.publish(sessionId, {
      type: "session-completed",
      data: { sessionId, status: "COMPLETED" },
    });
  }

  async withSessionLock<T>(
    sessionId: string,
    operation: () => Promise<T>,
  ): Promise<T> {
    const previous = this.sessionLocks.get(sessionId) ?? Promise.resolve();
    let release!: () => void;
    const current = new Promise<void>((resolve) => {
      release = resolve;
    });
    this.sessionLocks.set(sessionId, current);

    await previous;
    try {
      return await operation();
    } finally {
      release();
      if (this.sessionLocks.get(sessionId) === current) {
        this.sessionLocks.delete(sessionId);
      }
    }
  }

  private publish(sessionId: string, event: SubtitleEvent): void {
    const sessionListeners = this.listeners.get(sessionId);
    if (!sessionListeners) {
      return;
    }

    for (const listener of [...sessionListeners]) {
      listener(event);
    }
  }
}

export const subtitlePublisher = new SubtitlePublisher();