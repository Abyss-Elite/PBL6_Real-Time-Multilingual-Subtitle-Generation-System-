import { SettingRepository } from "./setting.repository";

import type {
  UpdateSettingDto,
  Theme,
  SubtitleFontSize,
} from "./setting.schema";

export class SettingError extends Error {
  constructor(
    public statusCode: number,
    message: string
  ) {
    super(message);
    this.name = "SettingError";
  }
}

export class SettingService {
  constructor(
    private readonly repository: SettingRepository
  ) {}

  private getUserId(): string {
    const userId = process.env.DEV_USER_ID;

    if (
      !userId ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        userId
      )
    ) {
      throw new SettingError(
        500,
        "DEV_USER_ID is missing or invalid"
      );
    }

    return userId;
  }

  async getMe() {
    const userId = this.getUserId();

    const user = await this.repository.findUser(userId);

    if (!user) {
      throw new SettingError(
        404,
        "Demo user not found"
      );
    }

    const [setting, targets] = await Promise.all([
      this.repository.findSetting(userId),
      this.repository.findTargetLanguages(userId),
    ]);

    const preferences = setting?.preferences ?? {};

    const themeValue = preferences.theme;
    const fontSizeValue = preferences.subtitleFontSize;

    const theme: Theme =
      themeValue === "light" ||
      themeValue === "dark" ||
      themeValue === "system"
        ? themeValue
        : "system";

    const subtitleFontSize: SubtitleFontSize =
      fontSizeValue === "small" ||
      fontSizeValue === "medium" ||
      fontSizeValue === "large"
        ? fontSizeValue
        : "medium";

    return {
      userId: user.id,
      email: user.email,
      displayName: user.displayName,

      theme,
      subtitleFontSize,

      interfaceLanguage:
        setting?.interfaceLanguage ?? "vi",

      defaultSourceLanguageCode:
        setting?.defaultSourceLanguageCode ?? null,

      defaultTargetLanguageCodes: targets.map(
        (target) => target.languageCode
      ),

      saveTranscriptHistory:
        setting?.saveTranscriptHistory ?? true,

      updatedAt: setting?.updatedAt ?? null,
    };
  }

  async updateMe(data: UpdateSettingDto) {
    const userId = this.getUserId();

    const user = await this.repository.findUser(userId);

    if (!user) {
      throw new SettingError(
        404,
        "Demo user not found"
      );
    }

    const current = await this.getMe();

    const sourceLanguage =
      data.defaultSourceLanguageCode !== undefined
        ? data.defaultSourceLanguageCode
        : current.defaultSourceLanguageCode;

    const targetLanguages =
      data.defaultTargetLanguageCodes !== undefined
        ? data.defaultTargetLanguageCodes
        : current.defaultTargetLanguageCodes;

    if (
      sourceLanguage &&
      targetLanguages.includes(sourceLanguage)
    ) {
      throw new SettingError(
        400,
        "Source language cannot be a target language"
      );
    }

    const codes = [
      ...(sourceLanguage ? [sourceLanguage] : []),
      ...targetLanguages,
    ];

    if (data.interfaceLanguage !== undefined) {
      codes.push(data.interfaceLanguage);
    }

    const uniqueCodes = [...new Set(codes)];

    const existingCodes =
      await this.repository.findLanguageCodes(uniqueCodes);

    const missingCodes = uniqueCodes.filter(
      (code) => !existingCodes.includes(code)
    );

    if (missingCodes.length > 0) {
      throw new SettingError(
        400,
        `Unsupported languages: ${missingCodes.join(", ")}`
      );
    }

    await this.repository.update(userId, data);

    return this.getMe();
  }
}