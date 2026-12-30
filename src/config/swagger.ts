
import { subtitleSessionSwagger } from "../apis/subtitle-sessions/subtitle-session.swagger";
import { internalSubtitlesSwagger } from "../apis/internal-subtitles/internal-subtitles.swagger";
import { settingSwagger } from "../apis/settings/setting.swagger";
import {
  languageSwaggerPaths,
  languageSwaggerSchemas,
} from "../apis/languages/language.swagger";
import { featureSwagger } from "./feature-swagger";

const swaggerDocument = {
  openapi: "3.0.3",
  info: {
    title: "PBL6 Real-Time Multilingual Subtitle API",
    version: "1.0.0",
    description:
      "API documentation for the PBL6 backend. Authenticated endpoints use a JWT access token in the Authorization header.",
  },
  servers: [
    {
      url: "http://localhost:4000",
      description: "Local development server (override with PORT)",
    },
  ],
  tags: [
    { name: "General", description: "Backend root and health endpoints" },
    { name: "Authentication", description: "Registration, login, tokens, profile and password reset" },
    { name: "Transcript history", description: "List, read, rename or delete the signed-in user's transcript sessions" },
    { name: "Subtitle Sessions", description: "Create and control live subtitle sessions" },
    { name: "Internal Subtitles", description: "Internal callbacks from the AI service" },
    { name: "Settings", description: "User display and language preferences" },
    { name: "Languages", description: "Supported languages and language preferences" },
    ...featureSwagger.tags,
  ],
  components: {
    securitySchemes: {
      bearerAuth: { type: "http", scheme: "bearer", bearerFormat: "JWT" },
    },
    parameters: {
      ...featureSwagger.parameters,
    },
    schemas: {
      ...languageSwaggerSchemas,
      ...settingSwagger.components.schemas,
      ...featureSwagger.schemas,
      ApiMessage: {
        type: "object",
        properties: {
          success: { type: "boolean", example: true },
          message: { type: "string", example: "Operation successful" },
        },
      },
      ApiError: {
        type: "object",
        properties: {
          success: { type: "boolean", example: false },
          message: { type: "string", example: "Invalid request" },
        },
      },
      AuthCredentials: {
        type: "object",
        required: ["email", "password"],
        properties: {
          email: { type: "string", format: "email", example: "test@example.com" },
          password: { type: "string", minLength: 8, example: "Test123456" },
        },
      },
      RegisterRequest: {
        allOf: [
          { $ref: "#/components/schemas/AuthCredentials" },
          {
            type: "object",
            properties: { displayName: { type: "string", nullable: true, example: "Test User" } },
          },
        ],
      },
      RefreshRequest: {
        type: "object",
        required: ["refreshToken"],
        properties: { refreshToken: { type: "string", example: "your-refresh-token" } },
      },
      ForgotPasswordRequest: {
        type: "object",
        required: ["email"],
        properties: { email: { type: "string", format: "email", example: "test@example.com" } },
      },
      ResetPasswordRequest: {
        type: "object",
        required: ["token", "newPassword"],
        properties: {
          token: { type: "string", example: "token-from-reset-link" },
          newPassword: { type: "string", minLength: 8, example: "NewTest123456" },
        },
      },
      VerifyEmailRequest: {
        type: "object",
        required: ["token"],
        properties: { token: { type: "string", example: "token-from-verification-link" } },
      },
      RegistrationPending: {
        type: "object",
        properties: {
          success: { type: "boolean", example: true },
          message: { type: "string", example: "Check your email to activate your account." },
          data: { type: "object", properties: { email: { type: "string", format: "email" } } },
        },
      },
      UpdateProfileRequest: {
        type: "object",
        properties: { displayName: { type: "string", nullable: true, example: "Test User Updated" } },
      },
      User: {
        type: "object",
        properties: {
          id: { type: "string", format: "uuid" },
          email: { type: "string", format: "email" },
          displayName: { type: "string", nullable: true },
          createdAt: { type: "string", format: "date-time" },
          updatedAt: { type: "string", format: "date-time" },
        },
      },
      TokenPair: {
        type: "object",
        properties: {
          user: { $ref: "#/components/schemas/User" },
          accessToken: { type: "string" },
          refreshToken: { type: "string" },
        },
      },
      AuthSuccess: {
        type: "object",
        properties: {
          success: { type: "boolean", example: true },
          message: { type: "string" },
          data: { $ref: "#/components/schemas/TokenPair" },
        },
      },
      UserSuccess: {
        type: "object",
        properties: {
          success: { type: "boolean", example: true },
          data: { $ref: "#/components/schemas/User" },
        },
      },
      LanguageSummary: {
        type: "object",
        properties: {
          code: { type: "string", example: "vi" },
          name: { type: "string", example: "Vietnamese" },
          nativeName: { type: "string", nullable: true, example: "Tiếng Việt" },
        },
      },
      TranscriptHistoryItem: {
        type: "object",
        properties: {
          id: { type: "string", format: "uuid" },
          title: { type: "string", nullable: true },
          status: { type: "string", enum: ["created", "active", "paused", "completed", "failed"] },
          sourceLanguage: { allOf: [{ $ref: "#/components/schemas/LanguageSummary" }], nullable: true },
          targetLanguages: { type: "array", items: { $ref: "#/components/schemas/LanguageSummary" } },
          startedAt: { type: "string", format: "date-time", nullable: true },
          endedAt: { type: "string", format: "date-time", nullable: true },
          createdAt: { type: "string", format: "date-time" },
          durationSeconds: { type: "integer", nullable: true, example: 120 },
          segmentCount: { type: "integer", example: 12 },
          media: {
            allOf: [{ $ref: "#/components/schemas/TranscriptMedia" }],
            nullable: true,
          },
        },
      },
      TranscriptTranslation: {
        type: "object",
        properties: {
          id: { type: "string", example: "42" },
          languageCode: { type: "string", example: "en" },
          languageName: { type: "string", example: "English" },
          text: { type: "string", example: "Hello, everyone." },
          modelName: { type: "string", nullable: true, example: "translation-model" },
        },
      },
      TranscriptSegment: {
        type: "object",
        properties: {
          id: { type: "string", example: "41" },
          sequenceNumber: { type: "integer", example: 1 },
          text: { type: "string", example: "Xin chào mọi người." },
          startMs: { type: "integer", nullable: true, example: 0 },
          endMs: { type: "integer", nullable: true, example: 2400 },
          confidence: { type: "number", format: "float", nullable: true, example: 0.98 },
          translations: { type: "array", items: { $ref: "#/components/schemas/TranscriptTranslation" } },
        },
      },
      TranscriptHistoryDetail: {
        allOf: [
          { $ref: "#/components/schemas/TranscriptHistoryItem" },
          {
            type: "object",
            properties: {
              sourceLanguage: {
                type: "object",
                nullable: true,
                properties: { code: { type: "string" }, name: { type: "string" } },
              },
              targetLanguages: {
                type: "array",
                items: { type: "object", properties: { code: { type: "string" }, name: { type: "string" } } },
              },
              segments: { type: "array", items: { $ref: "#/components/schemas/TranscriptSegment" } },
            },
          },
        ],
      },
    },
  },
  paths: {
    "/": {
      get: {
        tags: ["General"],
        summary: "Get backend welcome status",
        responses: {
          "200": {
            description: "Backend is running",
            content: { "application/json": { schema: { $ref: "#/components/schemas/ApiMessage" } } },
          },
        },
      },
    },
    "/api/health": {
      get: {
        tags: ["General"],
        summary: "Check backend health",
        responses: {
          "200": {
            description: "Backend is running",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    success: { type: "boolean", example: true },
                    data: {
                      type: "object",
                      properties: {
                        status: { type: "string", example: "ok" },
                        timestamp: { type: "string", format: "date-time" },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
    "/api/auth/register": {
      post: {
        tags: ["Authentication"],
        summary: "Register a user and send an email activation link",
        requestBody: { required: true, content: { "application/json": { schema: { $ref: "#/components/schemas/RegisterRequest" } } } },
        responses: {
          "201": { description: "Registration created; user must activate the email before login", content: { "application/json": { schema: { $ref: "#/components/schemas/RegistrationPending" } } } },
          "400": { description: "Required fields, email or password are invalid", content: { "application/json": { schema: { $ref: "#/components/schemas/ApiError" } } } },
          "409": { description: "Email is already registered", content: { "application/json": { schema: { $ref: "#/components/schemas/ApiError" } } } },
        },
      },
    },
    "/api/auth/verify-email": {
      post: {
        tags: ["Authentication"],
        summary: "Activate an account using the emailed verification token",
        requestBody: { required: true, content: { "application/json": { schema: { $ref: "#/components/schemas/VerifyEmailRequest" } } } },
        responses: {
          "200": { description: "Email verified; the user can now log in", content: { "application/json": { schema: { $ref: "#/components/schemas/ApiMessage" } } } },
          "400": { description: "Missing, invalid or expired verification token", content: { "application/json": { schema: { $ref: "#/components/schemas/ApiError" } } } },
        },
      },
    },
    "/api/auth/login": {
      post: {
        tags: ["Authentication"],
        summary: "Log in and issue tokens",
        requestBody: { required: true, content: { "application/json": { schema: { $ref: "#/components/schemas/AuthCredentials" } } } },
        responses: {
          "200": { description: "Login successful", content: { "application/json": { schema: { $ref: "#/components/schemas/AuthSuccess" } } } },
          "400": { description: "Email and password are required", content: { "application/json": { schema: { $ref: "#/components/schemas/ApiError" } } } },
          "401": { description: "Email or password is incorrect", content: { "application/json": { schema: { $ref: "#/components/schemas/ApiError" } } } },
          "403": { description: "Email has not been verified", content: { "application/json": { schema: { $ref: "#/components/schemas/ApiError" } } } },
        },
      },
    },
    "/api/auth/me": {
      get: {
        tags: ["Authentication"], summary: "Get the current user", security: [{ bearerAuth: [] }],
        responses: {
          "200": { description: "Current user information", content: { "application/json": { schema: { $ref: "#/components/schemas/UserSuccess" } } } },
          "401": { description: "Access token is missing, invalid or expired", content: { "application/json": { schema: { $ref: "#/components/schemas/ApiError" } } } },
          "404": { description: "User not found", content: { "application/json": { schema: { $ref: "#/components/schemas/ApiError" } } } },
        },
      },
    },
    "/api/auth/profile": {
      patch: {
        tags: ["Authentication"], summary: "Update the current user's display name", security: [{ bearerAuth: [] }],
        requestBody: { required: true, content: { "application/json": { schema: { $ref: "#/components/schemas/UpdateProfileRequest" } } } },
        responses: {
          "200": { description: "Profile updated", content: { "application/json": { schema: { $ref: "#/components/schemas/UserSuccess" } } } },
          "400": { description: "displayName must be a string", content: { "application/json": { schema: { $ref: "#/components/schemas/ApiError" } } } },
          "401": { description: "Access token is missing, invalid or expired", content: { "application/json": { schema: { $ref: "#/components/schemas/ApiError" } } } },
          "404": { description: "User not found", content: { "application/json": { schema: { $ref: "#/components/schemas/ApiError" } } } },
        },
      },
    },
    "/api/auth/refresh": {
      post: {
        tags: ["Authentication"], summary: "Rotate the access and refresh tokens",
        requestBody: { required: true, content: { "application/json": { schema: { $ref: "#/components/schemas/RefreshRequest" } } } },
        responses: {
          "200": { description: "New token pair returned", content: { "application/json": { schema: { $ref: "#/components/schemas/AuthSuccess" } } } },
          "400": { description: "refreshToken is required", content: { "application/json": { schema: { $ref: "#/components/schemas/ApiError" } } } },
          "401": { description: "Refresh token is invalid or expired", content: { "application/json": { schema: { $ref: "#/components/schemas/ApiError" } } } },
        },
      },
    },
    "/api/auth/logout": {
      post: {
        tags: ["Authentication"], summary: "Log out and revoke the current refresh token", security: [{ bearerAuth: [] }],
        responses: {
          "200": { description: "Logout successful", content: { "application/json": { schema: { $ref: "#/components/schemas/ApiMessage" } } } },
          "401": { description: "Access token is missing, invalid or expired", content: { "application/json": { schema: { $ref: "#/components/schemas/ApiError" } } } },
        },
      },
    },
    "/api/auth/forgot-password": {
      post: {
        tags: ["Authentication"], summary: "Request password reset instructions",
        description: "Returns the same response whether or not the email is registered. In development the reset link is logged by the server.",
        requestBody: { required: true, content: { "application/json": { schema: { $ref: "#/components/schemas/ForgotPasswordRequest" } } } },
        responses: {
          "200": { description: "Generic response to avoid revealing whether an email exists", content: { "application/json": { schema: { $ref: "#/components/schemas/ApiMessage" } } } },
          "400": { description: "Email is required", content: { "application/json": { schema: { $ref: "#/components/schemas/ApiError" } } } },
        },
      },
    },
    "/api/auth/reset-password": {
      post: {
        tags: ["Authentication"], summary: "Reset password using a reset token",
        requestBody: { required: true, content: { "application/json": { schema: { $ref: "#/components/schemas/ResetPasswordRequest" } } } },
        responses: {
          "200": { description: "Password reset; user must log in again", content: { "application/json": { schema: { $ref: "#/components/schemas/ApiMessage" } } } },
          "400": { description: "Missing fields, weak password or invalid/expired reset token", content: { "application/json": { schema: { $ref: "#/components/schemas/ApiError" } } } },
        },
      },
    },
    "/api/transcript-history": {
      get: {
        tags: ["Transcript history"], summary: "List transcript sessions for the current user", security: [{ bearerAuth: [] }],
        responses: {
          "200": {
            description: "Sessions sorted by creation time, newest first",
            content: { "application/json": { schema: { type: "object", properties: { success: { type: "boolean", example: true }, data: { type: "array", items: { $ref: "#/components/schemas/TranscriptHistoryItem" } } } } } },
          },
          "401": { description: "Access token is missing, invalid or expired", content: { "application/json": { schema: { $ref: "#/components/schemas/ApiError" } } } },
          "500": { description: "Internal server error", content: { "application/json": { schema: { $ref: "#/components/schemas/ApiError" } } } },
        },
      },
    },
    "/api/transcript-history/{id}": {
      parameters: [{ name: "id", in: "path", required: true, description: "Transcript session UUID", schema: { type: "string", format: "uuid" } }],
      get: {
        tags: ["Transcript history"], summary: "Get a transcript session with ordered segments and translations", security: [{ bearerAuth: [] }],
        responses: {
          "200": { description: "Transcript session detail", content: { "application/json": { schema: { type: "object", properties: { success: { type: "boolean", example: true }, data: { $ref: "#/components/schemas/TranscriptHistoryDetail" } } } } } },
          "401": { description: "Access token is missing, invalid or expired", content: { "application/json": { schema: { $ref: "#/components/schemas/ApiError" } } } },
          "404": { description: "Session does not exist or does not belong to the current user", content: { "application/json": { schema: { $ref: "#/components/schemas/ApiError" } } } },
          "500": { description: "Internal server error", content: { "application/json": { schema: { $ref: "#/components/schemas/ApiError" } } } },
        },
      },
      delete: {
        tags: ["Transcript history"], summary: "Delete a transcript session and its dependent records", security: [{ bearerAuth: [] }],
        responses: {
          "200": { description: "Transcript session deleted", content: { "application/json": { schema: { $ref: "#/components/schemas/ApiMessage" } } } },
          "401": { description: "Access token is missing, invalid or expired", content: { "application/json": { schema: { $ref: "#/components/schemas/ApiError" } } } },
          "404": { description: "Session does not exist or does not belong to the current user", content: { "application/json": { schema: { $ref: "#/components/schemas/ApiError" } } } },
          "500": { description: "Internal server error", content: { "application/json": { schema: { $ref: "#/components/schemas/ApiError" } } } },
        },
      },
      patch: {
        tags: ["Transcript history"],
        summary: "Update a transcript session title",
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["title"],
                properties: {
                  title: { type: "string", minLength: 1, maxLength: 255, example: "Demo buổi thuyết trình" },
                },
              },
            },
          },
        },
        responses: {
          "200": {
            description: "Session title updated",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    success: { type: "boolean", example: true },
                    data: { $ref: "#/components/schemas/TranscriptHistoryItem" },
                  },
                },
              },
            },
          },
          "400": { description: "Title must contain 1 to 255 non-whitespace characters", content: { "application/json": { schema: { $ref: "#/components/schemas/ApiError" } } } },
          "401": { description: "Access token is missing, invalid or expired", content: { "application/json": { schema: { $ref: "#/components/schemas/ApiError" } } } },
          "404": { description: "Session does not exist or does not belong to the current user", content: { "application/json": { schema: { $ref: "#/components/schemas/ApiError" } } } },
          "500": { description: "Internal server error", content: { "application/json": { schema: { $ref: "#/components/schemas/ApiError" } } } },
        },
      },
    },
    ...languageSwaggerPaths,
    ...subtitleSessionSwagger.paths,
    ...settingSwagger.paths,
    ...internalSubtitlesSwagger.paths,
    ...featureSwagger.paths,
  },
}

export default swaggerDocument;
