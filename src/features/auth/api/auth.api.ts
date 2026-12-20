import { apiClient } from "@/lib/api/client";
import type {
  AuthResponse,
  ForgotPasswordResponse,
  LoginRequest,
  MessageResponse,
  RegisterRequest,
  RegisterResponse,
} from "@/features/auth/model/auth.types";
import type { User } from "@/entities/user/model/types";

export const login = (data: LoginRequest) =>
  apiClient<AuthResponse>("/auth/login", { method: "POST", body: JSON.stringify(data) });

export const register = (data: RegisterRequest) =>
  apiClient<RegisterResponse>("/auth/register", { method: "POST", body: JSON.stringify(data) });

export const verifyEmail = (token: string) =>
  apiClient<MessageResponse>("/auth/verify-email", { method: "POST", body: JSON.stringify({ token }) });

export const forgotPassword = (email: string) =>
  apiClient<ForgotPasswordResponse>("/auth/forgot-password", { method: "POST", body: JSON.stringify({ email }) });

export const resetPassword = (token: string, newPassword: string) =>
  apiClient<MessageResponse>("/auth/reset-password", {
    method: "POST",
    body: JSON.stringify({ token, newPassword }),
  });

export const getCurrentUser = () => apiClient<{ success: boolean; data: User }>("/auth/me");

export const updateProfile = (displayName: string) =>
  apiClient<{ success: boolean; data: User }>("/auth/profile", {
    method: "PATCH",
    body: JSON.stringify({ displayName }),
  }).then((result) => result.data);

export const logout = () =>
  apiClient<MessageResponse>("/auth/logout", { method: "POST" });
