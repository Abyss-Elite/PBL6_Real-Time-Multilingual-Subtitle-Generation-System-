import { z } from "zod";

const languageCodeSchema = z
  .string()
  .trim()
  .regex(/^[a-z]{2,3}(?:-[a-z0-9]{2,8})*$/i)
  .transform((code) => code.toLowerCase());

export const segmentCallbackSchema = z
  .object({
    segmentId: z.string().trim().min(1).max(128),
    sequenceNumber: z.number().int().min(1),
    sourceLanguageCode: languageCodeSchema.nullable().optional(),
    text: z.string().trim().min(1),
    startMs: z.number().int().min(0),
    endMs: z.number().int().min(0),
    confidence: z.number().min(0).max(1).nullable(),
    speakerLabel: z.string().trim().min(1).max(100).nullable().optional(),
    translations: z
      .array(
        z
          .object({
            targetLanguageCode: languageCodeSchema,
            translatedText: z.string().trim().min(1),
          })
          .strict(),
      )
      .min(1)
      .max(20),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.endMs < data.startMs) {
      ctx.addIssue({
        code: "custom",
        path: ["endMs"],
        message: "endMs must be greater than or equal to startMs",
      });
    }

    const targetCodes = data.translations.map(
      (translation) => translation.targetLanguageCode,
    );
    if (new Set(targetCodes).size !== targetCodes.length) {
      ctx.addIssue({
        code: "custom",
        path: ["translations"],
        message: "Translation target languages must be unique",
      });
    }
  });

export const completeSessionSchema = z
  .object({
    status: z.literal("completed"),
  })
  .strict();

export type SegmentCallbackDto = z.infer<typeof segmentCallbackSchema>;
