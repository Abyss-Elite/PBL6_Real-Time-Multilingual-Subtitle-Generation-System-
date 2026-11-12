import type { Language } from "../model/language.types";

const API_URL = process.env.NEXT_PUBLIC_API_URL;

export async function getLanguages(): Promise<Language[]> {
  const response = await fetch(`${API_URL}/languages`);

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
    `${API_URL}/languages/${encodeURIComponent(code)}`,
  );

  if (!response.ok) {
    throw new Error("Failed to fetch language details");
  }

  const result = await response.json();

  return result.data;
}