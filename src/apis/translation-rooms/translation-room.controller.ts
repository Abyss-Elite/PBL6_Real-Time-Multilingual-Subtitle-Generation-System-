import type {
  NextFunction,
  Request,
  Response,
} from "express";
import { ZodError } from "zod";
import type { AuthenticatedRequest } from "../../middleware/auth.middleware";
import type {
  RoomEvent,
  RoomPublisher,
} from "../../realtime/room.publisher";
import type { TranslationRoom } from "../../entities/translation-room.entity";
import {
  createTranslationRoomSchema,
  joinTranslationRoomSchema,
  roomHistoryCursorSchema,
  roomCodeSchema,
  roomIdSchema,
  selectRoomLanguageSchema,
} from "./translation-room.schema";
import {
  TranslationRoomError,
  TranslationRoomService,
} from "./translation-room.service";

export class TranslationRoomController {
  constructor(
    private readonly service: TranslationRoomService,
    private readonly publisher: RoomPublisher,
  ) {}

  private serializeRoom(room: TranslationRoom & {
    myParticipant?: unknown;
    mySession?: unknown;
  }) {
    const {
      host,
      participants,
      sessions,
      languages,
      myParticipant,
      mySession,
      ...data
    } = room;
    return {
      ...data,
      host: host
        ? {
            id: host.id,
            email: host.email,
            displayName: host.displayName,
          }
        : null,
      languages: (languages ?? []).map((item) => ({
        code: item.languageCode,
        name: item.language?.name,
      })),
      participants: (participants ?? []).map((participant) => ({
        id: participant.id,
        displayName: participant.displayName,
        role: participant.role,
        status: participant.status,
        sourceLanguageCode: participant.sourceLanguageCode,
        joinedAt: participant.joinedAt,
        leftAt: participant.leftAt,
      })),
      sessions: (sessions ?? []).map((session) => ({
        id: session.id,
        roomParticipantId: session.roomParticipantId,
        sourceLanguageCode: session.sourceLanguageCode,
        targetLanguageCodes: session.targetLanguages.map(
          (target) => target.languageCode,
        ),
        status: session.status,
      })),
      myParticipant,
      mySession,
    };
  }

  private handleError(error: unknown, res: Response) {
    if (error instanceof ZodError) {
      return res.status(400).json({
        message: "Validation failed",
        errors: error.issues,
      });
    }
    if (error instanceof TranslationRoomError) {
      return res.status(error.statusCode).json({
        message: error.message,
      });
    }
    console.error("Translation room error:", error);
    return res.status(500).json({
      message: "Internal server error",
    });
  }

  create = async (req: AuthenticatedRequest, res: Response) => {
    try {
      const dto = createTranslationRoomSchema.parse(req.body);
      const room = await this.service.create(dto, req.user!.id);
      return res.status(201).json({
        data: this.serializeRoom(room),
      });
    } catch (error) {
      return this.handleError(error, res);
    }
  };

  listHistory = async (req: AuthenticatedRequest, res: Response) => {
    try {
      const data = await this.service.listHistory(req.user!.id);
      return res.status(200).json({ data });
    } catch (error) {
      return this.handleError(error, res);
    }
  };

  getById = async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { id } = roomIdSchema.parse(req.params);
      const room = await this.service.getById(id, req.user!.id);
      return res.status(200).json({
        data: this.serializeRoom(room),
      });
    } catch (error) {
      return this.handleError(error, res);
    }
  };

  join = async (req: AuthenticatedRequest, res: Response) => {
    try {
      const dto = joinTranslationRoomSchema.parse(req.body);
      const room = await this.service.join(dto, req.user!.id);
      return res.status(200).json({
        data: this.serializeRoom(room),
      });
    } catch (error) {
      return this.handleError(error, res);
    }
  };

  joinInfo = async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { roomCode } = roomCodeSchema.parse(req.params);
      const data = await this.service.getJoinInfo(roomCode);
      return res.status(200).json({ data });
    } catch (error) {
      return this.handleError(error, res);
    }
  };

  selectLanguage = async (
    req: AuthenticatedRequest,
    res: Response,
  ) => {
    try {
      const { id } = roomIdSchema.parse(req.params);
      const dto = selectRoomLanguageSchema.parse(req.body);
      const room = await this.service.selectLanguage(
        id,
        req.user!.id,
        dto.sourceLanguageCode,
      );
      return res.status(200).json({
        data: this.serializeRoom(room),
      });
    } catch (error) {
      return this.handleError(error, res);
    }
  };

  start = async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { id } = roomIdSchema.parse(req.params);
      const room = await this.service.start(id, req.user!.id);
      return res.status(200).json({
        data: this.serializeRoom(room),
      });
    } catch (error) {
      return this.handleError(error, res);
    }
  };

  end = async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { id } = roomIdSchema.parse(req.params);
      const data = await this.service.end(id, req.user!.id);
      return res.status(200).json({ data });
    } catch (error) {
      return this.handleError(error, res);
    }
  };

  leave = async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { id } = roomIdSchema.parse(req.params);
      const data = await this.service.leave(id, req.user!.id);
      return res.status(200).json({ data });
    } catch (error) {
      return this.handleError(error, res);
    }
  };

  history = async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { id } = roomIdSchema.parse(req.params);
      const data = await this.service.getHistory(id, req.user!.id);
      return res.status(200).json({ data });
    } catch (error) {
      return this.handleError(error, res);
    }
  };

  events = async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction,
  ) => {
    let unsubscribe: (() => void) | undefined;
    let heartbeat: NodeJS.Timeout | undefined;
    let disconnected = false;
    let replaying = true;
    let completionSent = false;
    let lastSentSegmentId = "0";
    const pending: RoomEvent[] = [];

    const cleanup = () => {
      disconnected = true;
      unsubscribe?.();
      if (heartbeat) clearInterval(heartbeat);
    };

    try {
      const { id } = roomIdSchema.parse(req.params);
      const headerCursor = req.get("Last-Event-ID");
      const cursor = roomHistoryCursorSchema.parse({
        afterSegmentId:
          headerCursor ?? req.query.afterSegmentId,
      }).afterSegmentId ?? "0";
      lastSentSegmentId = cursor;

      const room = await this.service.getById(id, req.user!.id);
      const selectedLanguage =
        room.myParticipant.sourceLanguageCode;
      if (!selectedLanguage) {
        throw new TranslationRoomError(
          409,
          "Select a room language before opening the event stream",
        );
      }

      res.status(200);
      res.set({
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
        "X-Accel-Buffering": "no",
      });
      res.flushHeaders();
      res.write(
        `event: connected\ndata: ${JSON.stringify({ roomId: id })}\n\n`,
      );

      const sendSubtitle = (data: {
        id: string;
        sequenceNumber: number;
        createdAt: string;
        participantId: string;
        participantName: string;
        sourceLanguageCode: string;
        text: string;
        languageCode: string;
        isOriginal: boolean;
        translations: Array<{
          targetLanguageCode: string;
          translatedText: string;
        }>;
      }) => {
        if (
          disconnected ||
          BigInt(data.id) <= BigInt(lastSentSegmentId)
        ) {
          return;
        }
        lastSentSegmentId = data.id;
        res.write(
          `id: ${data.id}\nevent: room-subtitle\ndata: ${JSON.stringify(data)}\n\n`,
        );
      };

      const sendRawSubtitle = (data: {
        id: string;
        sequenceNumber: number;
        createdAt: string;
        participantId: string;
        participantName: string;
        sourceLanguageCode: string;
        text: string;
        translations: Array<{
          targetLanguageCode: string;
          translatedText: string;
        }>;
      }) => {
        const isOriginal =
          data.sourceLanguageCode === selectedLanguage;
        const translation = data.translations.find(
          (item) =>
            item.targetLanguageCode === selectedLanguage,
        );
        const text = isOriginal
          ? data.text
          : translation?.translatedText;
        if (!text) return;
        sendSubtitle({
          id: data.id,
          sequenceNumber: data.sequenceNumber,
          createdAt: data.createdAt,
          participantId: data.participantId,
          participantName: data.participantName,
          sourceLanguageCode: data.sourceLanguageCode,
          languageCode: selectedLanguage,
          text,
          isOriginal,
          translations: data.translations,
        });
      };

      const sendCompletion = () => {
        if (disconnected || completionSent) return;
        completionSent = true;
        res.write(
          `event: room-completed\ndata: ${JSON.stringify({
            roomId: id,
            status: "COMPLETED",
          })}\n\n`,
        );
        cleanup();
        res.end();
      };

      const sendEvent = (event: RoomEvent) => {
        if (event.type === "room-completed") {
          sendCompletion();
        } else {
          sendRawSubtitle(event.data);
        }
      };

      unsubscribe = this.publisher.subscribe(id, (event) => {
        if (replaying) pending.push(event);
        else sendEvent(event);
      });

      heartbeat = setInterval(() => {
        if (!disconnected) res.write(": heartbeat\n\n");
      }, 15_000);
      res.on("close", cleanup);

      const replay = await this.service.getEvents(
        id,
        req.user!.id,
        cursor,
      );
      for (const event of replay) {
        sendSubtitle(event);
      }

      replaying = false;
      pending.sort((left, right) => {
        if (left.type === "room-completed") return 1;
        if (right.type === "room-completed") return -1;
        return BigInt(left.data.id) > BigInt(right.data.id)
          ? 1
          : -1;
      });
      for (const event of pending) sendEvent(event);

      if (room.status === "completed") {
        sendCompletion();
      }
    } catch (error) {
      cleanup();
      if (!res.headersSent) {
        if (error instanceof ZodError) {
          res.status(400).json({
            message: "Validation failed",
            errors: error.issues,
          });
        } else if (error instanceof TranslationRoomError) {
          res.status(error.statusCode).json({
            message: error.message,
          });
        } else {
          next(error);
        }
      } else if (!res.writableEnded) {
        res.write(
          `event: error\ndata: ${JSON.stringify({
            message: "Unable to load room events",
          })}\n\n`,
        );
        res.end();
      }
    }
  };
}
