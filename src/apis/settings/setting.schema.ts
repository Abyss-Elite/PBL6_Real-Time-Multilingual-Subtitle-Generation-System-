import { z } from "zod";

export const themeSchema = z.enum([
  "light",
  "dark",
  "system",
]);

export const subtitleFontSizeSchema = z.enum([
  "small",
  "medium",
  "large",
]);

export const updateSettingSchema = z
  .object({
    displayName: z.string().trim().min(1).max(100).nullable().optional(),

    theme: themeSchema.optional(),

    subtitleFontSize: subtitleFontSizeSchema.optional(),

    interfaceLanguage: z.string().trim().min(1).max(20).optional(),

    defaultSourceLanguageCode: z
      .string()
      .trim()
      .min(1)
      .max(10)
      .nullable()
      .optional(),

    defaultTargetLanguageCodes: z
      .array(z.string().trim().min(1).max(10))
      .max(2)
      .optional(),

    saveTranscriptHistory: z.boolean().optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    const targets = data.defaultTargetLanguageCodes;

    if (!targets) return;

    if (new Set(targets).size !== targets.length) {
      ctx.addIssue({
        code: "custom",
        path: ["defaultTargetLanguageCodes"],
        message: "Target languages must be unique",
      });
    }

    if (
      data.defaultSourceLanguageCode &&
      targets.includes(data.defaultSourceLanguageCode)
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["defaultTargetLanguageCodes"],
        message: "Source language cannot be a target language",
      });
    }
  });

export type UpdateSettingDto = z.infer<typeof updateSettingSchema>;

export type Theme = z.infer<typeof themeSchema>;

export type SubtitleFontSize = z.infer<
  typeof subtitleFontSizeSchema
>;