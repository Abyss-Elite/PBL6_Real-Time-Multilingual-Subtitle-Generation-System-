export type Theme = "light" | "dark" | "system";

export type SubtitleFontSize = "small" | "medium" | "large";

export interface UserSetting {
  userId: string;
  email: string;
  displayName: string | null;

  theme: Theme;
  subtitleFontSize: SubtitleFontSize;

  interfaceLanguage: string;
  defaultSourceLanguageCode: string | null;
  defaultTargetLanguageCodes: string[];

  saveTranscriptHistory: boolean;
  updatedAt: string | null;
}

export interface UpdateSettingDto {
  displayName?: string | null;
  theme?: Theme;
  subtitleFontSize?: SubtitleFontSize;
  interfaceLanguage?: string;
  defaultSourceLanguageCode?: string | null;
  defaultTargetLanguageCodes?: string[];
  saveTranscriptHistory?: boolean;
}