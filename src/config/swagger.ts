
const swaggerDocument = {
  openapi: "3.0.3",
  info: {
    title: "PBL6 Real-Time Multilingual Subtitle API",
    version: "1.0.0",
    description: "API documentation for PBL6 backend and authentication module",
  },
  servers: [
    {
      url: "http://localhost:4000",
      description: "Local development server",
    },
  ],
  tags: [
    {
      name: "Authentication",
      description: "Register, login, token management and password reset",
    },
    {
      name: "Health",
      description: "Backend health check",
    },
  ],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: "http",
        scheme: "bearer",
        bearerFormat: "JWT",
      },
    },
    schemas: {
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
            properties: {
              displayName: { type: "string", example: "Test User" },
            },
          },
        ],
      },
      RefreshRequest: {
        type: "object",
        required: ["refreshToken"],
        properties: {
          refreshToken: { type: "string", example: "your-refresh-token" },
        },
      },
      ForgotPasswordRequest: {
        type: "object",
        required: ["email"],
        properties: {
          email: { type: "string", format: "email", example: "test@example.com" },
        },
      },
      ResetPasswordRequest: {
        type: "object",
        required: ["token", "newPassword"],
        properties: {
          token: { type: "string", example: "token-from-reset-link" },
          newPassword: { type: "string", minLength: 8, example: "NewTest123456" },
        },
      },
      ApiMessage: {
        type: "object",
        properties: {
          success: { type: "boolean", example: true },
          message: { type: "string", example: "Operation successful" },
        },
      },
      UpdateProfileRequest: {
        type: "object",
        properties: {
          displayName: {
            type: "string",
            example: "Test User Updated",
          },
        },
      },
    },
  },
  paths: {
    "/api/health": {
      get: {
        tags: ["Health"],
        summary: "Check backend health",
        responses: {
          "200": {
            description: "Backend is running",
          },
        },
      },
    },
    "/api/auth/register": {
      post: {
        tags: ["Authentication"],
        summary: "Register a new user",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/RegisterRequest" },
            },
          },
        },
        responses: {
          "201": { description: "Registration successful; returns user and tokens" },
          "400": { description: "Invalid email or weak password" },
          "409": { description: "Email already registered" },
        },
      },
    },
    "/api/auth/login": {
      post: {
        tags: ["Authentication"],
        summary: "Log in",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/AuthCredentials" },
            },
          },
        },
        responses: {
          "200": { description: "Login successful; returns user and tokens" },
          "401": { description: "Incorrect email or password" },
        },
      },
    },
    "/api/auth/me": {
      get: {
        tags: ["Authentication"],
        summary: "Get the current user",
        security: [{ bearerAuth: [] }],
        responses: {
          "200": { description: "Current user information" },
          "401": { description: "Missing or invalid access token" },
        },
      },
    },
    "/api/auth/profile": {
      patch: {
        tags: ["Authentication"],
        summary: "Update the current user profile",
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                $ref: "#/components/schemas/UpdateProfileRequest",
              },
            },
          },
        },
        responses: {
          "200": {
            description: "Profile updated successfully",
          },
          "400": {
            description: "Invalid profile data",
          },
          "401": {
            description: "Missing or invalid access token",
          },
        },
      },
    },
    "/api/auth/refresh": {
      post: {
        tags: ["Authentication"],
        summary: "Refresh access and refresh tokens",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/RefreshRequest" },
            },
          },
        },
        responses: {
          "200": { description: "New token pair returned" },
          "401": { description: "Invalid or expired refresh token" },
        },
      },
    },
    "/api/auth/logout": {
      post: {
        tags: ["Authentication"],
        summary: "Log out the current user",
        security: [{ bearerAuth: [] }],
        responses: {
          "200": { description: "Refresh token revoked" },
          "401": { description: "Missing or invalid access token" },
        },
      },
    },
    "/api/auth/forgot-password": {
      post: {
        tags: ["Authentication"],
        summary: "Request a password reset",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/ForgotPasswordRequest" },
            },
          },
        },
        responses: {
          "200": { description: "Generic response to avoid revealing whether an email exists" },
          "400": { description: "Email is required" },
        },
      },
    },
    "/api/auth/reset-password": {
      post: {
        tags: ["Authentication"],
        summary: "Reset password using a reset token",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/ResetPasswordRequest" },
            },
          },
        },
        responses: {
          "200": { description: "Password reset successful" },
          "400": { description: "Invalid reset token or weak password" },
        },
      },
    },
  },
};

export default swaggerDocument;
