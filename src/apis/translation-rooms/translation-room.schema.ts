import { z } from "zod";

const languageCodeSchema = z
  .string()
  .trim()
  .regex(/^[a-z]{2,3}(?:-[a-z0-9]{2,8})*$/i)
  .transform((code) => code.toLowerCase());

export const createTranslationRoomSchema = z
  .object({
    name: z.string().trim().min(1).max(255),
    languageCodes: z
      .array(languageCodeSchema)
      .min(1)
      .max(3),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (new Set(data.languageCodes).size !== data.languageCodes.length) {
      ctx.addIssue({
        code: "custom",
        path: ["languageCodes"],
        message: "Room languages must be unique",
      });
    }
  });

export const joinTranslationRoomSchema = z
  .object({
    roomCode: z.string().trim().min(1).max(16),
    sourceLanguageCode: languageCodeSchema,
  })
  .strict();

export const roomCodeSchema = z.object({
  roomCode: z.string().trim().min(1).max(16),
});

export const selectRoomLanguageSchema = z
  .object({
    sourceLanguageCode: languageCodeSchema,
  })
  .strict();

export const roomIdSchema = z.object({
  id: z.string().uuid(),
});

export const roomHistoryCursorSchema = z.object({
  afterSegmentId: z
    .string()
    .regex(/^\d+$/)
    .optional(),
});

export type CreateTranslationRoomDto =
  z.infer<typeof createTranslationRoomSchema>;
export type JoinTranslationRoomDto =
  z.infer<typeof joinTranslationRoomSchema>;
