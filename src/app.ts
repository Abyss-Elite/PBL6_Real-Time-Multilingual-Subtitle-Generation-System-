
import express, {
  type RequestHandler,
  type ErrorRequestHandler,
} from "express";
import cors from "cors";
import helmet from "helmet";
import authRoutes from "./route/auth.route";
import swaggerDocument from "./config/swagger";
import transcriptRoutes
  from "./route/transcript-history.route";
import swaggerUi from "swagger-ui-express";
import subtitleSessionRouter from "./apis/subtitle-sessions/subtitle-session.route";
import { AppDataSource } from "./config/data-source";
import { subtitleSessionSwagger } from "./apis/subtitle-sessions/subtitle-session.swagger";
import { createLanguageRouter } from "./apis/languages/language.router";
import { HttpError } from "./apis/languages/language.schema";
import settingRouter from "./apis/settings/setting.route";
import { settingSwagger } from "./apis/settings/setting.swagger";
import internalSubtitlesRouter from "./apis/internal-subtitles/internal-subtitles.router";
import { internalSubtitlesSwagger } from "./apis/internal-subtitles/internal-subtitles.swagger";
import {
  languageSwaggerPaths,
  languageSwaggerSchemas,
} from "./apis/languages/language.swagger";
import audioJobsRouter from "./apis/audio-jobs/audio-jobs.router";
import videoJobsRouter from "./apis/video-jobs/video-jobs.router";
import vocabularyRouter from "./apis/vocabulary/vocabulary.router";
import translationRoomRouter from "./apis/translation-rooms/translation-room.router";
import usersRouter from "./apis/users/users.router";

const app = express();
const configuredOrigins = process.env.CORS_ORIGIN
  ?.split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);
const corsOrigins =
  configuredOrigins && configuredOrigins.length > 0
    ? configuredOrigins
    : ["http://localhost:3000", "http://localhost:3001"];

app.use(helmet());

app.use(
  cors({
    origin: corsOrigins,
    credentials: true,
  }),
);

app.use(express.json());

app.use(
  cors({
    origin: process.env.CORS_ORIGIN || "http://localhost:3001",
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

const requireAuth: RequestHandler = (_req, res) => {
  res.status(501).json({
    success: false,
    message: "Authentication is not implemented yet",
  });
};


app.use(
  "/api",
  createLanguageRouter(AppDataSource, requireAuth),
);

app.use("/api/subtitle-sessions", subtitleSessionRouter);
app.use("/api/settings", settingRouter);
app.use("/api/internal", internalSubtitlesRouter);
app.use("/api/audio-jobs", audioJobsRouter);
app.use("/api/video-jobs", videoJobsRouter);
app.use("/api/vocabulary", vocabularyRouter);
app.use("/api/translation-rooms", translationRoomRouter);
app.use("/api/users", usersRouter);
// const swaggerDocument = {
//   openapi: "3.0.0",

//   info: {
//     title: "PBL6 Backend API",
//     version: "1.0.0",
//     description:
//       "API documentation for Real-Time Multilingual Subtitle Generation System",
//   },

//   servers: [
//     {
//       url: `http://localhost:${process.env.PORT || 3000}`,
//       description: "Local development server",
//     },
//   ],

//   components: {
//     securitySchemes: {
//       bearerAuth: {
//         type: "http",
//         scheme: "bearer",
//         bearerFormat: "JWT",
//       },
//     },

//     schemas: {
//       ...languageSwaggerSchemas,
//       ...settingSwagger.components.schemas,
//     },
//   },

//   paths: {
//     ...languageSwaggerPaths,
//     ...subtitleSessionSwagger.paths,
//     ...settingSwagger.paths,
//     ...internalSubtitlesSwagger.paths,
//   },
// };

app.use(
  "/api-docs",
  swaggerUi.serve,
  swaggerUi.setup(swaggerDocument),
);

app.use((_req, res) => {
  res.status(404).json({
    success: false,
    message: "API endpoint not found",
  });
});

const errorHandler: ErrorRequestHandler = (
  err,
  _req,
  res,
  _next,
) => {
  if (err instanceof HttpError) {
    res.status(err.statusCode).json({
      success: false,
      message: err.message,
    });
    return;
  }

  console.error("Unhandled error:", err);

  res.status(500).json({
    success: false,
    message: "Internal Server Error",
  });
};

app.use(errorHandler);

export default app;
