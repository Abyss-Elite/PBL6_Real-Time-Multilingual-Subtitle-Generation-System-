import "reflect-metadata";
import "dotenv/config";

import { AppDataSource } from "../config/data-source";

const languages = [
  { code: "vi", name: "Vietnamese" },
  { code: "en", name: "English" },
  { code: "ja", name: "Japanese" },
  { code: "ko", name: "Korean" },
  { code: "zh", name: "Chinese" },
  { code: "fr", name: "French" },
  { code: "de", name: "German" },
  { code: "es", name: "Spanish" },
  { code: "th", name: "Thai" },
  { code: "id", name: "Indonesian" },
];

async function seedLanguages() {
  try {
    await AppDataSource.initialize();

    console.log("Database connected successfully");

    for (const language of languages) {
      await AppDataSource.query(
        `
        INSERT INTO languages (code, name)
        VALUES ($1, $2)
        ON CONFLICT (code)
        DO UPDATE SET name = EXCLUDED.name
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