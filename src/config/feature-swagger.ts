const errorResponse = {
  description: "Request failed",
  content: {
    "application/json": {
      schema: { $ref: "#/components/schemas/ApiError" },
    },
  },
};

const authenticatedResponses = {
  "401": {
    description: "Access token is missing, invalid or expired",
    content: {
      "application/json": {
        schema: { $ref: "#/components/schemas/ApiError" },
      },
    },
  },
};

const jobIdParameter = {
  name: "id",
  in: "path",
  required: true,
  description: "Job UUID",
  schema: { type: "string", format: "uuid" },
};

const userIdParameter = {
  name: "id",
  in: "path",
  required: true,
  description: "User UUID",
  schema: { type: "string", format: "uuid" },
};

const vocabularyIdParameter = {
  name: "id",
  in: "path",
  required: true,
  description: "Vocabulary entry UUID",
  schema: { type: "string", format: "uuid" },
};

const mediaUploadHeaders = [
  {
    name: "X-File-Name",
    in: "header",
    required: true,
    description: "Original file name including a supported extension.",
    schema: { type: "string", example: "demo.mp3" },
  },
  {
    name: "X-Auto-Detect",
    in: "header",
    required: false,
    description: 'Set to "false" to specify the source language; otherwise source detection is enabled.',
    schema: { type: "boolean", default: true },
  },
  {
    name: "X-Source-Language",
    in: "header",
    required: false,
    description: "Required when X-Auto-Detect is false.",
    schema: { type: "string", example: "en" },
  },
  {
    name: "X-Target-Languages",
    in: "header",
    required: true,
    description: "Comma-separated target language codes.",
    schema: { type: "string", example: "vi,ja" },
  },
];

export const featureSwagger = {
  tags: [
    { name: "Users", description: "Admin-only account listing and details" },
    { name: "Audio jobs", description: "Upload and process audio files" },
    { name: "Video jobs", description: "Upload video files and process their audio tracks" },
    { name: "Vocabulary", description: "Analyze and manage the current user's vocabulary notebook" },
  ],
  parameters: {
    JobId: jobIdParameter,
    UserId: userIdParameter,
    VocabularyId: vocabularyIdParameter,
  },
  schemas: {
    TranscriptMedia: {
      type: "object",
      required: ["kind", "jobId", "fileName", "mimeType"],
      properties: {
        kind: { type: "string", enum: ["audio", "video"] },
        jobId: { type: "string", format: "uuid" },
        fileName: { type: "string" },
        mimeType: { type: "string" },
        durationMs: { type: "string", nullable: true },
      },
    },
    ManagedUser: {
      type: "object",
      properties: {
        id: { type: "string", format: "uuid" },
        email: { type: "string", format: "email" },
        displayName: { type: "string", nullable: true },
        role: { type: "string", enum: ["USER", "ADMIN"] },
        emailVerifiedAt: { type: "string", format: "date-time", nullable: true },
        createdAt: { type: "string", format: "date-time" },
        updatedAt: { type: "string", format: "date-time" },
      },
    },
    ManagedUserListResponse: {
      type: "object",
      properties: {
        success: { type: "boolean", example: true },
        data: {
          type: "array",
          items: { $ref: "#/components/schemas/ManagedUser" },
        },
      },
    },
    ManagedUserResponse: {
      type: "object",
      properties: {
        success: { type: "boolean", example: true },
        data: { $ref: "#/components/schemas/ManagedUser" },
      },
    },
    MediaJob: {
      type: "object",
      description: "Persisted audio or video processing job.",
      properties: {
        id: { type: "string", format: "uuid" },
        userId: { type: "string", format: "uuid", nullable: true },
        mediaFileId: { type: "string", format: "uuid" },
        subtitleSessionId: { type: "string", format: "uuid", nullable: true },
        status: {
          type: "string",
          enum: ["queued", "uploading", "processing", "completed", "failed", "cancelled"],
        },
        progressPercent: { type: "integer", minimum: 0, maximum: 100 },
        renderStatus: {
          type: "string",
          enum: ["queued", "uploading", "processing", "completed", "failed", "cancelled"],
          description: "Video render status; present on video job records.",
        },
        sourceLanguageCode: { type: "string", nullable: true, example: "en" },
        autoDetectSourceLanguage: { type: "boolean" },
        targetLanguageCodes: { type: "array", items: { type: "string" } },
        retryCount: { type: "integer" },
        errorCode: { type: "string", nullable: true },
        errorMessage: { type: "string", nullable: true },
        startedAt: { type: "string", format: "date-time", nullable: true },
        completedAt: { type: "string", format: "date-time", nullable: true },
        createdAt: { type: "string", format: "date-time" },
        updatedAt: { type: "string", format: "date-time" },
        fileName: { type: "string" },
        durationMs: { oneOf: [{ type: "string" }, { type: "integer" }], nullable: true },
        mediaKind: { type: "string", enum: ["audio", "video"] },
      },
    },
    MediaJobCreatedResponse: {
      type: "object",
      properties: {
        success: { type: "boolean", example: true },
        data: {
          type: "object",
          properties: {
            id: { type: "string", format: "uuid" },
            status: { type: "string", example: "queued" },
            progressPercent: { type: "integer", example: 0 },
            sessionId: { type: "string", format: "uuid" },
            sourceLanguageCode: { type: "string", nullable: true, example: "en" },
            targetLanguageCodes: { type: "array", items: { type: "string" } },
            fileName: { type: "string", example: "demo.mp3" },
            durationMs: { type: "integer", example: 30000 },
            mediaKind: { type: "string", enum: ["audio", "video"] },
            createdAt: { type: "string", format: "date-time" },
          },
        },
      },
    },
    MediaJobResponse: {
      type: "object",
      properties: {
        success: { type: "boolean", example: true },
        data: { $ref: "#/components/schemas/MediaJob" },
      },
    },
    MediaJobResultResponse: {
      type: "object",
      properties: {
        success: { type: "boolean", example: true },
        data: {
          type: "object",
          properties: {
            job: { $ref: "#/components/schemas/MediaJob" },
            session: {
              allOf: [{ $ref: "#/components/schemas/TranscriptHistoryDetail" }],
              description: "Transcript session with segments and translations.",
            },
          },
        },
      },
    },
    VocabularyAnalyzeRequest: {
      type: "object",
      additionalProperties: false,
      required: ["term", "sourceLanguageCode", "targetLanguageCode"],
      properties: {
        term: { type: "string", minLength: 1, maxLength: 255, example: "communication" },
        context: { type: "string", maxLength: 4000, default: "" },
        sourceLanguageCode: { type: "string", minLength: 2, maxLength: 10, example: "en" },
        targetLanguageCode: { type: "string", minLength: 2, maxLength: 10, example: "vi" },
        sessionId: { type: "string", format: "uuid" },
        segmentId: { type: "string", pattern: "^\\d+$", example: "123" },
      },
    },
    VocabularyAnalysis: {
      type: "object",
      required: [
        "translation",
        "definition",
        "partOfSpeech",
        "pronunciation",
        "exampleSentence",
        "collocations",
        "relatedWords",
      ],
      properties: {
        translation: { type: "string", minLength: 1, maxLength: 2000, example: "giao tiếp" },
        definition: { type: "string", minLength: 1, maxLength: 4000 },
        partOfSpeech: { type: "string", nullable: true, example: "noun" },
        pronunciation: { type: "string", nullable: true },
        exampleSentence: { type: "string", nullable: true },
        collocations: { type: "array", maxItems: 5, items: { type: "string" } },
        relatedWords: { type: "array", maxItems: 5, items: { type: "string" } },
      },
    },
    VocabularySaveRequest: {
      type: "object",
      additionalProperties: false,
      required: ["term", "sourceLanguageCode", "targetLanguageCode", "analysis"],
      properties: {
        term: { type: "string", minLength: 1, maxLength: 255, example: "communication" },
        context: { type: "string", maxLength: 4000, default: "" },
        sourceLanguageCode: { type: "string", minLength: 2, maxLength: 10, example: "en" },
        targetLanguageCode: { type: "string", minLength: 2, maxLength: 10, example: "vi" },
        sessionId: { type: "string", format: "uuid" },
        segmentId: { type: "string", pattern: "^\\d+$", example: "123" },
        analysis: { $ref: "#/components/schemas/VocabularyAnalysis" },
        },
    },
    VocabularyEntry: {
      type: "object",
      properties: {
        id: { type: "string", format: "uuid" },
        userId: { type: "string", format: "uuid" },
        term: { type: "string" },
        sourceLanguageCode: { type: "string" },
        targetLanguageCode: { type: "string" },
        sourceContext: { type: "string", nullable: true },
        translation: { type: "string" },
        definition: { type: "string" },
        partOfSpeech: { type: "string", nullable: true },
        pronunciation: { type: "string", nullable: true },
        exampleSentence: { type: "string", nullable: true },
        collocations: { type: "array", items: { type: "string" } },
        relatedWords: { type: "array", items: { type: "string" } },
        sessionId: { type: "string", format: "uuid", nullable: true },
        segmentId: { type: "string", nullable: true },
        notes: { type: "string", nullable: true },
        isMastered: { type: "boolean" },
        createdAt: { type: "string", format: "date-time" },
        updatedAt: { type: "string", format: "date-time" },
        sourceLanguage: { $ref: "#/components/schemas/LanguageSummary" },
        targetLanguage: { $ref: "#/components/schemas/LanguageSummary" },
      },
    },
    VocabularyEntryResponse: {
      type: "object",
      properties: {
        success: { type: "boolean", example: true },
        data: { $ref: "#/components/schemas/VocabularyEntry" },
      },
    },
    VocabularyListResponse: {
      type: "object",
      properties: {
        success: { type: "boolean", example: true },
        data: {
          type: "array",
          items: { $ref: "#/components/schemas/VocabularyEntry" },
        },
      },
    },
    UpdateVocabularyMasteredRequest: {
      type: "object",
      required: ["isMastered"],
      properties: { isMastered: { type: "boolean", example: true } },
    },
  },
  paths: {
    "/api/users": {
      get: {
        tags: ["Users"],
        summary: "List user accounts (admin only)",
        description: "Returns public account fields ordered by creation time, newest first.",
        security: [{ bearerAuth: [] }],
        responses: {
          "200": {
            description: "User accounts",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/ManagedUserListResponse" },
              },
            },
          },
          "401": authenticatedResponses["401"],
          "403": {
            description: "The authenticated user is not an administrator",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/ApiError" },
              },
            },
          },
          "500": errorResponse,
        },
      },
    },
    "/api/users/{id}": {
      parameters: [{ $ref: "#/components/parameters/UserId" }],
      get: {
        tags: ["Users"],
        summary: "Get a user account (admin only)",
        security: [{ bearerAuth: [] }],
        responses: {
          "200": {
            description: "User details",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/ManagedUserResponse" },
              },
            },
          },
          "401": authenticatedResponses["401"],
          "403": {
            description: "The authenticated user is not an administrator",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/ApiError" },
              },
            },
          },
          "404": errorResponse,
          "500": errorResponse,
        },
      },
    },
    "/api/audio-jobs": {
      post: {
        tags: ["Audio jobs"],
        summary: "Upload audio and create a transcription job",
        description: "Send the raw file bytes as the request body; this is not multipart/form-data. Files are normalized with FFmpeg and dispatched to BE1. Maximum upload size defaults to 50 MiB and decoded duration is limited to 2 hours.",
        security: [{ bearerAuth: [] }],
        parameters: mediaUploadHeaders,
        requestBody: {
          required: true,
          content: {
            "audio/wav": { schema: { type: "string", format: "binary" } },
            "audio/mpeg": { schema: { type: "string", format: "binary" } },
            "audio/mp4": { schema: { type: "string", format: "binary" } },
            "audio/flac": { schema: { type: "string", format: "binary" } },
          },
        },
        responses: {
          "201": {
            description: "Audio job created and queued",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/MediaJobCreatedResponse" },
              },
            },
          },
          "400": errorResponse,
          "401": authenticatedResponses["401"],
          "413": { description: "Upload exceeds the configured size or duration limit", content: errorResponse.content },
          "415": { description: "Unsupported MIME/extension or invalid audio signature", content: errorResponse.content },
          "422": { description: "Audio could not be decoded", content: errorResponse.content },
          "503": { description: "BE1 dispatch or FFmpeg is not configured", content: errorResponse.content },
          "500": errorResponse,
        },
      },
    },
    "/api/audio-jobs/{id}": {
      parameters: [{ $ref: "#/components/parameters/JobId" }],
      get: {
        tags: ["Audio jobs"],
        summary: "Get audio job status",
        security: [{ bearerAuth: [] }],
        responses: {
          "200": {
            description: "Job status",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/MediaJobResponse" },
              },
            },
          },
          "401": authenticatedResponses["401"],
          "404": errorResponse,
        },
      },
    },
    "/api/audio-jobs/{id}/result": {
      parameters: [{ $ref: "#/components/parameters/JobId" }],
      get: {
        tags: ["Audio jobs"],
        summary: "Get audio transcription result",
        security: [{ bearerAuth: [] }],
        responses: {
          "200": {
            description: "Job with its subtitle session, transcript segments and translations",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/MediaJobResultResponse" },
              },
            },
          },
          "401": authenticatedResponses["401"],
          "404": errorResponse,
          "409": { description: "Job has no transcript session", content: errorResponse.content },
        },
      },
    },
    "/api/audio-jobs/{id}/audio": {
      parameters: [{ $ref: "#/components/parameters/JobId" }],
      get: {
        tags: ["Audio jobs"],
        summary: "Download or play the uploaded audio file",
        security: [{ bearerAuth: [] }],
        responses: {
          "200": {
            description: "Raw audio file",
            content: {
              "audio/wav": { schema: { type: "string", format: "binary" } },
              "audio/mpeg": { schema: { type: "string", format: "binary" } },
              "audio/mp4": { schema: { type: "string", format: "binary" } },
              "audio/flac": { schema: { type: "string", format: "binary" } },
            },
          },
          "401": authenticatedResponses["401"],
          "404": errorResponse,
        },
      },
    },
    "/api/audio-jobs/{id}/retry": {
      parameters: [{ $ref: "#/components/parameters/JobId" }],
      post: {
        tags: ["Audio jobs"],
        summary: "Retry a failed audio job",
        description: "Only failed jobs can be retried. The stored media file must still exist.",
        security: [{ bearerAuth: [] }],
        responses: {
          "200": {
            description: "Job queued for retry with a new subtitle session",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/MediaJobResponse" },
              },
            },
          },
          "401": authenticatedResponses["401"],
          "404": errorResponse,
          "409": { description: "Job is not failed", content: errorResponse.content },
          "502": errorResponse,
          "503": errorResponse,
        },
      },
    },
    "/api/audio-jobs/{id}/cancel": {
      parameters: [{ $ref: "#/components/parameters/JobId" }],
      post: {
        tags: ["Audio jobs"],
        summary: "Cancel an active audio job",
        description: "Only queued, uploading or processing audio jobs can be cancelled.",
        security: [{ bearerAuth: [] }],
        responses: {
          "200": {
            description: "Job cancelled",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/MediaJobResponse" },
              },
            },
          },
          "401": authenticatedResponses["401"],
          "404": errorResponse,
          "409": { description: "Job is no longer cancellable", content: errorResponse.content },
        },
      },
    },
    "/api/video-jobs": {
      post: {
        tags: ["Video jobs"],
        summary: "Upload video and create a transcription job",
        description: "Send raw video file bytes, not multipart/form-data. FFmpeg extracts and normalizes the audio track before dispatching it to BE1. Maximum upload size defaults to 50 MiB and extracted audio is limited to 2 hours.",
        security: [{ bearerAuth: [] }],
        parameters: [
          ...mediaUploadHeaders,
          {
            name: "X-Duration-Ms",
            in: "header",
            required: false,
            description: "Optional client-reported duration. Server also checks extracted audio duration.",
            schema: { type: "integer", example: 30000 },
          },
        ],
        requestBody: {
          required: true,
          content: {
            "video/mp4": { schema: { type: "string", format: "binary" } },
            "video/quicktime": { schema: { type: "string", format: "binary" } },
            "video/x-matroska": { schema: { type: "string", format: "binary" } },
            "video/webm": { schema: { type: "string", format: "binary" } },
          },
        },
        responses: {
          "201": {
            description: "Video job created and queued",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/MediaJobCreatedResponse" },
              },
            },
          },
          "400": errorResponse,
          "401": authenticatedResponses["401"],
          "413": { description: "Upload exceeds the configured size or duration limit", content: errorResponse.content },
          "415": { description: "Unsupported MIME type or file extension", content: errorResponse.content },
          "422": { description: "Video audio could not be extracted", content: errorResponse.content },
          "502": errorResponse,
          "503": { description: "BE1 dispatch or FFmpeg is not configured", content: errorResponse.content },
          "500": errorResponse,
        },
      },
    },
    "/api/video-jobs/{id}": {
      parameters: [{ $ref: "#/components/parameters/JobId" }],
      get: {
        tags: ["Video jobs"],
        summary: "Get video job status",
        security: [{ bearerAuth: [] }],
        responses: {
          "200": {
            description: "Job status",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/MediaJobResponse" },
              },
            },
          },
          "401": authenticatedResponses["401"],
          "404": errorResponse,
        },
      },
    },
    "/api/video-jobs/{id}/result": {
      parameters: [{ $ref: "#/components/parameters/JobId" }],
      get: {
        tags: ["Video jobs"],
        summary: "Get video transcription result",
        security: [{ bearerAuth: [] }],
        responses: {
          "200": {
            description: "Job with subtitle session, transcript segments and translations",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/MediaJobResultResponse" },
              },
            },
          },
          "401": authenticatedResponses["401"],
          "404": errorResponse,
          "409": { description: "Job has no transcript session", content: errorResponse.content },
        },
      },
    },
    "/api/video-jobs/{id}/media": {
      parameters: [{ $ref: "#/components/parameters/JobId" }],
      get: {
        tags: ["Video jobs"],
        summary: "Download or play the uploaded video",
        security: [{ bearerAuth: [] }],
        responses: {
          "200": {
            description: "Raw video file",
            content: {
              "video/mp4": { schema: { type: "string", format: "binary" } },
              "video/quicktime": { schema: { type: "string", format: "binary" } },
              "video/x-matroska": { schema: { type: "string", format: "binary" } },
              "video/webm": { schema: { type: "string", format: "binary" } },
            },
          },
          "401": authenticatedResponses["401"],
          "404": errorResponse,
        },
      },
    },
    "/api/video-jobs/{id}/retry": {
      parameters: [{ $ref: "#/components/parameters/JobId" }],
      post: {
        tags: ["Video jobs"],
        summary: "Retry a failed video job",
        description: "Only failed jobs with an existing subtitle session and stored video file can be retried. There is no video-job cancel endpoint.",
        security: [{ bearerAuth: [] }],
        responses: {
          "200": {
            description: "Job queued for retry with a new subtitle session",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/MediaJobResponse" },
              },
            },
          },
          "401": authenticatedResponses["401"],
          "404": errorResponse,
          "409": { description: "Job is not retryable or has no session", content: errorResponse.content },
          "422": errorResponse,
          "503": errorResponse,
        },
      },
    },
    "/api/vocabulary/analyze": {
      post: {
        tags: ["Vocabulary"],
        summary: "Analyze a word or phrase using the configured vocabulary provider",
        description: "Requires VOCABULARY_API_KEY and an available external provider. Optional sessionId and segmentId must belong to the authenticated user.",
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/VocabularyAnalyzeRequest" },
            },
          },
        },
        responses: {
          "200": {
            description: "Vocabulary analysis",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    success: { type: "boolean", example: true },
                    data: { $ref: "#/components/schemas/VocabularyAnalysis" },
                  },
                },
              },
            },
          },
          "400": errorResponse,
          "401": authenticatedResponses["401"],
          "404": errorResponse,
          "429": {
            description: "Provider quota/rate limit; may include Retry-After",
            headers: {
              "Retry-After": {
                schema: { type: "integer" },
                description: "Seconds to wait before retrying, when provided.",
              },
            },
            content: { "application/json": { schema: { $ref: "#/components/schemas/ApiError" } } },
          },
          "502": errorResponse,
          "503": errorResponse,
        },
      },
    },
    "/api/vocabulary": {
      get: {
        tags: ["Vocabulary"],
        summary: "List the current user's vocabulary entries",
        security: [{ bearerAuth: [] }],
        parameters: [
          {
            name: "q",
            in: "query",
            required: false,
            description: "Search term, translation or definition; query is limited to 100 characters and results to 200 entries.",
            schema: { type: "string", maxLength: 100, example: "communication" },
          },
        ],
        responses: {
          "200": {
            description: "Vocabulary entries for the authenticated user",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/VocabularyListResponse" },
              },
            },
          },
          "401": authenticatedResponses["401"],
        },
      },
      post: {
        tags: ["Vocabulary"],
        summary: "Create or update a vocabulary entry",
        description: "An existing entry with the same user, term and source/target language pair is updated instead of duplicated.",
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/VocabularySaveRequest" },
            },
          },
        },
        responses: {
          "200": {
            description: "Vocabulary entry saved",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/VocabularyEntryResponse" },
              },
            },
          },
          "400": errorResponse,
          "401": authenticatedResponses["401"],
          "404": errorResponse,
          "500": errorResponse,
        },
      },
    },
    "/api/vocabulary/{id}": {
      parameters: [{ $ref: "#/components/parameters/VocabularyId" }],
      patch: {
        tags: ["Vocabulary"],
        summary: "Mark a vocabulary entry as mastered or learning",
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/UpdateVocabularyMasteredRequest" },
            },
          },
        },
        responses: {
          "200": {
            description: "Vocabulary status updated",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/VocabularyEntryResponse" },
              },
            },
          },
          "400": errorResponse,
          "401": authenticatedResponses["401"],
          "404": errorResponse,
        },
      },
      delete: {
        tags: ["Vocabulary"],
        summary: "Delete a vocabulary entry",
        security: [{ bearerAuth: [] }],
        responses: {
          "200": {
            description: "Vocabulary entry deleted",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    success: { type: "boolean", example: true },
                    data: {
                      type: "object",
                      properties: { id: { type: "string", format: "uuid" } },
                    },
                  },
                },
              },
            },
          },
          "401": authenticatedResponses["401"],
          "404": errorResponse,
        },
      },
    },
  },
};
