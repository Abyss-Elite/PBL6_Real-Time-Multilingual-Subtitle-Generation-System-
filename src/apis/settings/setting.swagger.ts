export const settingSwagger = {
  paths: {
    "/api/v1/settings/me": {
      get: {
        tags: ["Settings"],
        summary: "Get current demo user settings",
        description:
          "Retrieve profile, appearance, subtitle preferences and default languages for the demo user.",
        responses: {
          200: {
            description: "Settings retrieved successfully",
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/UserSettings",
                },
              },
            },
          },
          404: {
            description: "Demo user not found",
          },
          500: {
            description: "Server error or invalid DEV_USER_ID",
          },
        },
      },

      patch: {
        tags: ["Settings"],
        summary: "Update current demo user settings",
        description:
          "Partially update profile, appearance, subtitle preferences and default languages.",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                $ref: "#/components/schemas/UpdateUserSettings",
              },
              example: {
                displayName: "Demo User",
                theme: "dark",
                subtitleFontSize: "large",
                interfaceLanguage: "vi",
                defaultSourceLanguageCode: "vi",
                defaultTargetLanguageCodes: ["en", "ja"],
                saveTranscriptHistory: true,
              },
            },
          },
        },
        responses: {
          200: {
            description: "Settings updated successfully",
          },
          400: {
            description: "Invalid settings or language codes",
          },
          404: {
            description: "Demo user not found",
          },
          500: {
            description: "Internal server error",
          },
        },
      },
    },
  },

  components: {
    schemas: {
      UserSettings: {
        type: "object",
        properties: {
          data: {
            type: "object",
            properties: {
              userId: {
                type: "string",
                format: "uuid",
              },
              email: {
                type: "string",
                format: "email",
              },
              displayName: {
                type: "string",
                nullable: true,
              },
              theme: {
                type: "string",
                enum: ["light", "dark", "system"],
              },
              subtitleFontSize: {
                type: "string",
                enum: ["small", "medium", "large"],
              },
              interfaceLanguage: {
                type: "string",
              },
              defaultSourceLanguageCode: {
                type: "string",
                nullable: true,
              },
              defaultTargetLanguageCodes: {
                type: "array",
                items: {
                  type: "string",
                },
              },
              saveTranscriptHistory: {
                type: "boolean",
              },
              updatedAt: {
                type: "string",
                format: "date-time",
                nullable: true,
              },
            },
          },
        },
      },

      UpdateUserSettings: {
        type: "object",
        additionalProperties: false,
        properties: {
          displayName: {
            type: "string",
            maxLength: 100,
            nullable: true,
          },
          theme: {
            type: "string",
            enum: ["light", "dark", "system"],
          },
          subtitleFontSize: {
            type: "string",
            enum: ["small", "medium", "large"],
          },
          interfaceLanguage: {
            type: "string",
            maxLength: 20,
          },
          defaultSourceLanguageCode: {
            type: "string",
            maxLength: 10,
            nullable: true,
          },
          defaultTargetLanguageCodes: {
            type: "array",
            maxItems: 2,
            uniqueItems: true,
            items: {
              type: "string",
            },
          },
          saveTranscriptHistory: {
            type: "boolean",
          },
        },
      },
    },
  },
};