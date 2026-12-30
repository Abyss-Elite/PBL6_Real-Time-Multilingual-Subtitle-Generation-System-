const API_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000/api";
export const AUTH_SESSION_CHANGED_EVENT = "authSessionChanged";

type ApiEnvelope<T> = { success?: boolean; message?: string; data?: T };

function clearSession() {
  localStorage.removeItem("accessToken");
  localStorage.removeItem("refreshToken");
  localStorage.removeItem("user");
  window.dispatchEvent(new Event(AUTH_SESSION_CHANGED_EVENT));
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

export async function refreshAuthSession(): Promise<boolean> {
  const refreshed = await refreshAccessToken();
  if (!refreshed && typeof window !== "undefined") clearSession();
  return refreshed;
}

function isPublicAuthRequest(input: RequestInfo | URL) {
  const rawUrl = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
  return /\/auth\/(login|register|verify-email|forgot-password|reset-password|refresh)(?:[/?#]|$)/.test(rawUrl);
}

/** Fetch an authenticated endpoint and transparently rotate an expired access token once. */
export async function authenticatedFetch(
  input: RequestInfo | URL,
  options: RequestInit = {},
): Promise<Response> {
  const send = (retry: boolean): Promise<Response> => {
    const headers = new Headers(options.headers);
    const accessToken = typeof window !== "undefined" ? localStorage.getItem("accessToken") : null;
    if (accessToken) headers.set("Authorization", `Bearer ${accessToken}`);
    return fetch(input, { ...options, headers }).then(async (response) => {
      if (response.status !== 401 || typeof window === "undefined" || isPublicAuthRequest(input)) {
        return response;
      }
      if (retry) {
        clearSession();
        return response;
      }
      if (await refreshAuthSession()) return send(true);
      return response;
    });
  };

  return send(false);
}

async function request<T>(endpoint: string, options: RequestInit): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const response = await authenticatedFetch(`${API_URL}${endpoint}`, { ...options, headers });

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
