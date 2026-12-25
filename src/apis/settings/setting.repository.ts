import { EntityManager } from "typeorm";
import { AppDataSource } from "../../config/data-source";

import { User } from "../../entities/user.entity";
import { UserSetting } from "../../entities/user-setting.entity";
import { UserDefaultTargetLanguage } from "../../entities/user-default-target-language.entity";
import { Language } from "../../entities/language.entity";

import type { UpdateSettingDto } from "./setting.schema";

export class SettingRepository {
  async findUser(userId: string) {
    return AppDataSource.getRepository(User).findOne({
      where: { id: userId },
    });
  }

  async findSetting(userId: string) {
    return AppDataSource.getRepository(UserSetting).findOne({
      where: { userId },
    });
  }

  async findTargetLanguages(userId: string) {
    return AppDataSource.getRepository(
      UserDefaultTargetLanguage
    ).createQueryBuilder("target")
      .innerJoin("target.language", "language", "language.isActive = true")
      .where("target.userId = :userId", { userId })
      .orderBy("target.languageCode", "ASC")
      .getMany();
  }

  async findLanguageCodes(codes: string[]) {
    if (codes.length === 0) return [];

    const languages = await AppDataSource.getRepository(
      Language
    )
      .createQueryBuilder("language")
      .where("language.code IN (:...codes)", { codes })
      .andWhere("language.isActive = true")
      .getMany();

    return languages.map((language) => language.code);
  }

  async update(
    userId: string,
    data: UpdateSettingDto
  ): Promise<void> {
    await AppDataSource.transaction(
      async (manager: EntityManager) => {
        const userRepository = manager.getRepository(User);
        const settingRepository =
          manager.getRepository(UserSetting);
        const targetRepository = manager.getRepository(
          UserDefaultTargetLanguage
        );

        // 1. Cập nhật hồ sơ
        if (data.displayName !== undefined) {
          await userRepository.update(
            { id: userId },
            { displayName: data.displayName }
          );
        }

        // 2. Tạo Settings nếu chưa tồn tại
        let setting = await settingRepository.findOne({
          where: { userId },
        });

        if (!setting) {
          setting = settingRepository.create({
            userId,
            interfaceLanguage: "vi",
            saveTranscriptHistory: true,
            preferences: {},
          });
        }

        // 3. Cập nhật các cột Settings
        if (data.interfaceLanguage !== undefined) {
          setting.interfaceLanguage = data.interfaceLanguage;
        }

        if (
          data.defaultSourceLanguageCode !== undefined
        ) {
          setting.defaultSourceLanguageCode =
            data.defaultSourceLanguageCode;
        }

        if (data.saveTranscriptHistory !== undefined) {
          setting.saveTranscriptHistory =
            data.saveTranscriptHistory;
        }

        // 4. Cập nhật JSONB preferences
        const preferences = {
          ...(setting.preferences ?? {}),
        };

        if (data.theme !== undefined) {
          preferences.theme = data.theme;
        }

        if (data.subtitleFontSize !== undefined) {
          preferences.subtitleFontSize =
            data.subtitleFontSize;
        }

        setting.preferences = preferences;

        await settingRepository.save(setting);

        // 5. Thay thế danh sách ngôn ngữ đích nếu được gửi
        if (data.defaultTargetLanguageCodes !== undefined) {
          await targetRepository.delete({ userId });

          if (data.defaultTargetLanguageCodes.length > 0) {
            const targets =
              data.defaultTargetLanguageCodes.map(
                (languageCode) =>
                  targetRepository.create({
                    userId,
                    languageCode,
                  })
              );

            await targetRepository.save(targets);
          }
        }
      }
    );
  }
}
