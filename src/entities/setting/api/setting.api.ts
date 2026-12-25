import type {
  UserSetting,
  UpdateSettingDto,
} from "../model/setting.types";
import { authenticatedFetch } from "@/lib/api/client";

const API_URL = process.env.NEXT_PUBLIC_API_URL;

interface ApiResponse<T> {
  data: T;
  message?: string;
}

async function request<T>(
  endpoint: string,
  options?: RequestInit
): Promise<T> {
  const response = await authenticatedFetch(`${API_URL}${endpoint}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...options?.headers,
    },
    cache: "no-store",
  });

  const result = (await response.json()) as ApiResponse<T>;

  if (!response.ok) {
    throw new Error(result.message || "Request failed");
  }

  return result.data;
}

export function getSettings(): Promise<UserSetting> {
  return request<UserSetting>("/settings/me");
}

export function updateSettings(
  data: UpdateSettingDto
): Promise<UserSetting> {
  return request<UserSetting>("/settings/me", {
    method: "PATCH",
    body: JSON.stringify(data),
  });
}
