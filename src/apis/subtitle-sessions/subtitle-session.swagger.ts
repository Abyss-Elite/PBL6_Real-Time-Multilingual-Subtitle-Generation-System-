export const subtitleSessionSwagger = {
  paths: {
    "/api/v1/subtitle-sessions": {
      post: {
        tags: ["Subtitle Sessions"],
        summary: "Create subtitle session",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: [
                  "sourceLanguageCode",
                  "targetLanguageCodes",
                ],
                properties: {
                  sourceLanguageCode: {
                    type: "string",
                    example: "vi",
                  },
                  targetLanguageCodes: {
                    type: "array",
                    minItems: 1,
                    maxItems: 2,
                    uniqueItems: true,
                    items: { type: "string" },
                    example: ["en", "ja"],
                  },
                  autoDetectSourceLanguage: {
                    type: "boolean",
                    default: false,
                  },
                  title: {
                    type: "string",
                    nullable: true,
                  },
                },
              },
            },
          },
        },
        responses: {
          201: { description: "Session created" },
          400: { description: "Invalid request" },
        },
      },
    },
    "/api/v1/subtitle-sessions/{id}": {
      get: {
        tags: ["Subtitle Sessions"],
        summary: "Get subtitle session",
        parameters: [
          {
            in: "path",
            name: "id",
            required: true,
            schema: { type: "string", format: "uuid" },
          },
        ],
        responses: {
          200: { description: "Session found" },
          404: { description: "Session not found" },
        },
      },
    },
    ...Object.fromEntries(
      ["start", "stop"].map((action) => [
        `/api/v1/subtitle-sessions/{id}/${action}`,
        {
          patch: {
            tags: ["Subtitle Sessions"],
            summary: `${action} subtitle session`,
            parameters: [
              {
                in: "path",
                name: "id",
                required: true,
                schema: { type: "string", format: "uuid" },
              },
            ],
            responses: {
              200: { description: "Session updated" },
              404: { description: "Session not found" },
              409: { description: "Invalid state transition" },
            },
          },
        },
      ])
    ),
    "/api/v1/subtitle-sessions/{id}/segments": {
      get: {
        tags: ["Subtitle Sessions"],
        summary: "Get transcript segments with translations",
        parameters: [
          {
            in: "path",
            name: "id",
            required: true,
            schema: { type: "string", format: "uuid" },
          },
          {
            in: "query",
            name: "afterSequence",
            schema: { type: "integer", default: 0 },
          },
          {
            in: "query",
            name: "limit",
            schema: { type: "integer", default: 50 },
          },
        ],
        responses: {
          200: { description: "Transcript segments" },
        },
      },
    },
  },
};