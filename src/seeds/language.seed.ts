import "reflect-metadata";
import "dotenv/config";

import { AppDataSource } from "../config/data-source";

const languages = [
  { code: "vi", name: "Vietnamese" },
  { code: "en", name: "English" },
  { code: "ja", name: "Japanese" },
];

async function seedLanguages() {
  try {
    await AppDataSource.initialize();

    console.log("Database connected successfully");

    await AppDataSource.query(
      `UPDATE languages SET "isActive" = false WHERE code NOT IN ('vi', 'en', 'ja')`,
    );

    for (const language of languages) {
      await AppDataSource.query(
        `
        INSERT INTO languages (code, name)
        VALUES ($1, $2)
        ON CONFLICT (code)
        DO UPDATE SET name = EXCLUDED.name, "isActive" = true
        `,
        [language.code, language.name],
      );
    }

    console.log(
      `Successfully seeded ${languages.length} languages`,
    );
  } catch (error) {
    console.error("Failed to seed languages:", error);
    process.exitCode = 1;
  } finally {
    if (AppDataSource.isInitialized) {
      await AppDataSource.destroy();
    }
  }
}

void seedLanguages();
