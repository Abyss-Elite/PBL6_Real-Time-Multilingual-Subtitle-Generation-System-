
import express from "express";
import cors from "cors";
import helmet from "helmet";
import authRoutes from "./route/auth.route";
import swaggerUi from "swagger-ui-express";
import swaggerDocument from "./config/swagger";
import transcriptRoutes
  from "./route/transcript-history.route";

const app = express();

app.use(helmet());

app.use(
  cors({
    origin: process.env.CORS_ORIGIN || "http://localhost:3000",
  }),
);

app.use(express.json({ limit: "1mb" }));

// Swagger UI
app.use(
  "/api-docs",
  swaggerUi.serve,
  swaggerUi.setup(swaggerDocument),
);

// Root
app.get("/", (_req, res) => {
  res.json({
    success: true,
    message: "PBL6 Backend API is running",
  });
});

// Health check
app.get("/api/health", (_req, res) => {
  res.status(200).json({
    success: true,
    data: {
      status: "ok",
      timestamp: new Date().toISOString(),
    },
  });
});

// Authentication APIs
app.use("/api/auth", authRoutes);

app.use(
  "/api/transcript-history",
  transcriptRoutes,
);

export default app;
