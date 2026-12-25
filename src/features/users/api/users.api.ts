import { apiClient } from "@/lib/api/client";

export interface ManagedUser {
  id: string;
  email: string;
  displayName: string | null;
  role: "USER" | "ADMIN";
  emailVerifiedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export const listUsers = () => apiClient<{ success: boolean; data: ManagedUser[] }>("/users");
export const getUser = (id: string) => apiClient<{ success: boolean; data: ManagedUser }>(`/users/${encodeURIComponent(id)}`);
