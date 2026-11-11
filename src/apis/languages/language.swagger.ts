export const languageSwaggerPaths = {
  "/api/v1/languages": {
    get: {
      tags: ["Languages"],
      summary: "List supported languages",
      responses: {
        "200": { description: "Language list" },
      },
    },
  },

  "/api/v1/languages/{code}": {
    get: {
      tags: ["Languages"],
      summary: "Get language by code",
      parameters: [
        {
          in: "path",
          name: "code",
          required: true,
          schema: { type: "string" },
        },
      ],
      responses: {
        "200": { description: "Language" },
        "404": { description: "Not found" },
      },
    },
  },

  "/api/v1/users/me/target-languages": {
    get: {
      tags: ["Languages"],
      summary: "Get my default target languages",
      security: [{ bearerAuth: [] }],
      responses: {
        "200": { description: "Defaults" },
        "401": { description: "Unauthorized" },
      },
    },

    put: {
      tags: ["Languages"],
      summary: "Replace my default target languages",
      security: [{ bearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              $ref: "#/components/schemas/TargetLanguagesRequest",
            },
          },
        },
      },
      responses: {
        "200": { description: "Updated" },
        "400": { description: "Invalid input" },
      },
    },
  },

  "/api/v1/subtitle-sessions/{id}/languages": {
    get: {
      tags: ["Languages"],
      summary: "Get session languages",
      security: [{ bearerAuth: [] }],
      parameters: [
        {
          in: "path",
          name: "id",
          required: true,
          schema: {
            type: "string",
            format: "uuid",
          },
        },
      ],
      responses: {
        "200": { description: "Session languages" },
        "404": { description: "Session not found" },
      },
    },

    put: {
      tags: ["Languages"],
      summary: "Replace session target languages",
      security: [{ bearerAuth: [] }],
      parameters: [
        {
          in: "path",
          name: "id",
          required: true,
          schema: {
            type: "string",
            format: "uuid",
          },
        },
      ],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              $ref: "#/components/schemas/TargetLanguagesRequest",
            },
          },
        },
      },
      responses: {
        "200": { description: "Updated" },
        "400": { description: "Invalid input" },
        "404": { description: "Session not found" },
      },
    },
  },
};

export const languageSwaggerSchemas = {
  TargetLanguagesRequest: {
    type: "object",
    required: ["targetLanguages"],
    properties: {
      targetLanguages: {
        type: "array",
        minItems: 1,
        maxItems: 20,
        uniqueItems: true,
        items: {
          type: "string",
          example: "vi",
        },
      },
    },
  },
};