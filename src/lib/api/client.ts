const API_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000/api";

type ApiEnvelope<T> = { success?: boolean; message?: string; data?: T };

function clearSession() {
  localStorage.removeItem("accessToken");
  localStorage.removeItem("refreshToken");
  localStorage.removeItem("user");
  window.dispatchEvent(new Event("authSessionExpired"));
}

let refreshRequest: Promise<boolean> | null = null;

async function refreshAccessToken(): Promise<boolean> {
  const refreshToken = localStorage.getItem("refreshToken");
  if (!refreshToken) return false;

  if (!refreshRequest) {
    refreshRequest = fetch(`${API_URL}/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken }),
    })
      .then(async (response) => {
        if (!response.ok) return false;
        const result = (await response.json()) as ApiEnvelope<{
          accessToken: string;
          refreshToken: string;
          user: unknown;
        }>;
        if (!result.success || !result.data) return false;
        localStorage.setItem("accessToken", result.data.accessToken);
        localStorage.setItem("refreshToken", result.data.refreshToken);
        localStorage.setItem("user", JSON.stringify(result.data.user));
        return true;
      })
      .catch(() => false)
      .finally(() => {
        refreshRequest = null;
      });
  }

  return refreshRequest;
}

async function request<T>(endpoint: string, options: RequestInit, retried = false): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const token = typeof window !== "undefined" ? localStorage.getItem("accessToken") : null;
  if (token && !headers.has("Authorization")) headers.set("Authorization", `Bearer ${token}`);

  const response = await fetch(`${API_URL}${endpoint}`, { ...options, headers });
  const publicAuthAction = ["/auth/login", "/auth/register", "/auth/verify-email", "/auth/forgot-password", "/auth/reset-password"].includes(endpoint);
  if (response.status === 401 && !retried && typeof window !== "undefined" && endpoint !== "/auth/refresh" && !publicAuthAction) {
    const refreshed = await refreshAccessToken();
    if (refreshed) return request<T>(endpoint, options, true);
    if (localStorage.getItem("refreshToken")) clearSession();
  }

  const result = (await response.json().catch(() => ({}))) as ApiEnvelope<T>;
  if (!response.ok || result.success === false) {
    throw new Error(result.message || "Something went wrong");
  }
  return result as T;
}

export function apiClient<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  return request<T>(endpoint, options);
}

export function clearAuthSession() {
  if (typeof window !== "undefined") clearSession();
}
