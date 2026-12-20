import type { Language } from "../model/language.types";
import { getApiBaseUrl } from "@/entities/subtitle-session/api/subtitle-session.api";

export async function getLanguages(): Promise<Language[]> {
  const response = await fetch(`${getApiBaseUrl()}/languages`, {
    credentials: "include",
  });

  if (!response.ok) {
    throw new Error("Failed to fetch languages");
  }

  const result = await response.json();

  return result.data;
}

export async function getLanguageByCode(
  code: string,
): Promise<Language> {
  const response = await fetch(
    `${getApiBaseUrl()}/languages/${encodeURIComponent(code)}`,
    { credentials: "include" },
  );

  if (!response.ok) {
    throw new Error("Failed to fetch language details");
  }

  const result = await response.json();

  return result.data;
}