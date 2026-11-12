import { z } from "zod";

export const createSubtitleSessionSchema = z
  .object({
    sourceLanguageCode: z.string().trim().min(1).max(10),
    targetLanguageCodes: z.array(z.string().trim().min(1).max(10))
      .min(1)
      .max(2),
    autoDetectSourceLanguage: z.boolean().default(false),
    title: z.string().trim().max(255).nullish(),
  })
  .superRefine((data, ctx) => {
    const targets = data.targetLanguageCodes;

    if (new Set(targets).size !== targets.length) {
      ctx.addIssue({
        code: "custom",
        path: ["targetLanguageCodes"],
        message: "Target languages must be unique",
      });
    }

    if (targets.includes(data.sourceLanguageCode)) {
      ctx.addIssue({
        code: "custom",
        path: ["targetLanguageCodes"],
        message: "Source language cannot be a target language",
      });
    }
  });

export const sessionIdSchema = z.object({
  id: z.string().uuid(),
});

export const segmentQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(50),
  afterSequence: z.coerce.number().int().min(0).default(0),
});

export type CreateSubtitleSessionDto =
  z.infer<typeof createSubtitleSessionSchema>;