import "reflect-metadata";
import "dotenv/config";

import app from "./app";
import { AppDataSource } from "./config/data-source";

const PORT = Number(process.env.PORT ?? 3000);

async function bootstrap() {
  try {
    if (!AppDataSource.isInitialized) {
      await AppDataSource.initialize();
    }

    console.log("PostgreSQL connected successfully");

    app.listen(PORT,'0.0.0.0' ,() => {
      console.log(`Backend running at http://localhost:${PORT}`);
      console.log(`Health check: http://localhost:${PORT}/api/health`);
      console.log(`Auth API: http://localhost:${PORT}/api/auth`);
      console.log(`Swagger UI: http://localhost:${PORT}/api-docs`);
    });
  } catch (error) {
    console.error("Failed to start Backend:", error);
    process.exit(1);
  }
}

void bootstrap();
