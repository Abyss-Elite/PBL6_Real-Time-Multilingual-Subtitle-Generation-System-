export const translationRoomSwaggerPaths = {
  "/api/translation-rooms": {
    post: {
      tags: ["Translation Rooms"],
      summary: "Create a translation room",
      security: [{ bearerAuth: [] }],
      responses: { 201: { description: "Room created" } },
    },
  },
  "/api/translation-rooms/join": {
    post: {
      tags: ["Translation Rooms"],
      summary: "Join a waiting room by room code",
      security: [{ bearerAuth: [] }],
      responses: { 200: { description: "Participant joined" } },
    },
  },
  "/api/translation-rooms/history": {
    get: {
      tags: ["Translation Rooms"],
      summary: "List completed rooms for the current user",
      security: [{ bearerAuth: [] }],
      responses: { 200: { description: "Room history" } },
    },
  },
  "/api/translation-rooms/{id}": {
    get: {
      tags: ["Translation Rooms"],
      summary: "Get room details",
      security: [{ bearerAuth: [] }],
      responses: { 200: { description: "Room details" } },
    },
  },
  "/api/translation-rooms/{id}/start": {
    patch: {
      tags: ["Translation Rooms"],
      summary: "Start a room as host",
      security: [{ bearerAuth: [] }],
      responses: { 200: { description: "Room active" } },
    },
  },
  "/api/translation-rooms/{id}/end": {
    patch: {
      tags: ["Translation Rooms"],
      summary: "End a room as host",
      security: [{ bearerAuth: [] }],
      responses: { 200: { description: "Room closing" } },
    },
  },
  "/api/translation-rooms/{id}/events": {
    get: {
      tags: ["Translation Rooms"],
      summary: "Subscribe to participant-filtered room subtitle events",
      security: [{ bearerAuth: [] }],
      responses: {
        200: {
          description: "Server-sent room subtitle events",
          content: {
            "text/event-stream": { schema: { type: "string" } },
          },
        },
      },
    },
  },
  "/api/translation-rooms/{id}/history": {
    get: {
      tags: ["Translation Rooms"],
      summary: "Get completed room transcript",
      security: [{ bearerAuth: [] }],
      responses: { 200: { description: "Room transcript" } },
    },
  },
};
