
import "dotenv/config";
import app from "./app";
import { AppDataSource } from "./config/data-source";

const PORT = Number(process.env.PORT) || 4000;

async function startServer() {
  try {
    await AppDataSource.initialize();

    console.log("PostgreSQL connected successfully");

    app.listen(PORT, () => {
      console.log(`Backend running at http://localhost:${PORT}`);
      console.log(`Health check: http://localhost:${PORT}/api/health`);
      console.log(`Auth API: http://localhost:${PORT}/api/auth`);
    });
  } catch (error) {
    console.error("Failed to start backend:", error);
    process.exit(1);
  }
}

void startServer();
