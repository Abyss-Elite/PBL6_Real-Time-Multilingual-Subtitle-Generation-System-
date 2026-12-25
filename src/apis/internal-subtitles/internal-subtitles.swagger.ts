export const internalSubtitlesSwagger = {
  paths: {
    "/api/internal/sessions/{id}/segments": {
      post: {
        tags: ["Internal Subtitles"],
        summary: "Persist a subtitle segment callback from BE1",
        parameters: [
          {
            in: "header",
            name: "X-Internal-API-Key",
            required: true,
            schema: { type: "string" },
          },
          {
            in: "path",
            name: "id",
            required: true,
            schema: { type: "string", format: "uuid" },
          },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: [
                  "segmentId",
                  "sequenceNumber",
                  "text",
                  "startMs",
                  "endMs",
                  "confidence",
                  "translations",
                ],
                properties: {
                  segmentId: { type: "string" },
                  sequenceNumber: { type: "integer", minimum: 1 },
                  sourceLanguageCode: {
                    type: "string",
                    description: "Detected source language. Required for auto-detect sessions when BE1 can identify it.",
                    example: "vi",
                  },
                  text: { type: "string" },
                  startMs: { type: "integer", minimum: 0 },
                  endMs: { type: "integer", minimum: 0 },
                  confidence: {
                    type: "number",
                    nullable: true,
                    minimum: 0,
                    maximum: 1,
                  },
                  translations: {
                    type: "array",
                    minItems: 0,
                    maxItems: 2,
                    items: {
                      type: "object",
                      required: ["targetLanguageCode", "translatedText"],
                      properties: {
                        targetLanguageCode: { type: "string" },
                        translatedText: { type: "string" },
                      },
                    },
                  },
                },
              },
            },
          },
        },
        responses: {
          201: { description: "Segment persisted" },
          200: { description: "Duplicate callback accepted" },
          400: { description: "Invalid payload or target language" },
          401: { description: "Invalid callback API key" },
          409: { description: "Invalid session state or sequence conflict" },
          503: { description: "Internal callback key is not configured" },
        },
      },
    },
    "/api/internal/sessions/{id}/complete": {
      post: {
        tags: ["Internal Subtitles"],
        summary: "Mark a subtitle session complete after final callbacks",
        parameters: [
          {
            in: "header",
            name: "X-Internal-API-Key",
            required: true,
            schema: { type: "string" },
          },
          {
            in: "path",
            name: "id",
            required: true,
            schema: { type: "string", format: "uuid" },
          },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["status"],
                properties: { status: { type: "string", enum: ["completed"] } },
              },
            },
          },
        },
        responses: {
          200: { description: "Session completed or already completed" },
          401: { description: "Invalid callback API key" },
          409: { description: "Session cannot be completed in its current state" },
          503: { description: "Internal callback key is not configured" },
        },
      },
    },
  },
};
