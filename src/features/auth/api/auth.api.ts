import { apiClient } from "@/lib/api/client";
import type {
  AuthResponse,
  LoginRequest,
  RegisterRequest,
  ForgotPasswordResponse,
} from "@/features/auth/model/auth.types";

export async function login(data: LoginRequest) {
  return apiClient<AuthResponse>("/auth/login", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export async function register(data: RegisterRequest) {
  return apiClient<AuthResponse>("/auth/register", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export async function forgotPassword(
  email: string
): Promise<ForgotPasswordResponse> {
  return apiClient<ForgotPasswordResponse>("/auth/forgot-password", {
    method: "POST",
    body: JSON.stringify({ email }),
  });
}

import type { User } from "@/entities/user/model/types";

interface ApiResponse<T> {
  success: boolean;
  message?: string;
  data: T;
}

export async function updateProfile(
  displayName: string,
): Promise<User> {
  const accessToken = localStorage.getItem("accessToken");

  const response = await fetch(
    "http://localhost:4000/api/auth/profile",
    {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({
        displayName,
      }),
    },
  );

  const result = (await response.json()) as ApiResponse<User>;

  if (!response.ok || !result.success) {
    throw new Error(
      result.message || "Unable to update profile",
    );
  }

  // QUAN TRỌNG: Trả về result.data
  return result.data;
}