"use client";

import {
  createContext,
  startTransition,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

export type DisplayLanguage = "vi" | "en" | "ja";
export type Theme = "light" | "dark";

export interface AppPreferences {
  theme: Theme;
  displayLanguage: DisplayLanguage;
  fontSize: string;
  showSource: boolean;
  showTranslated: boolean;
  autoScroll: boolean;
  sourceLanguage: string;
  targetLanguage: string;
}

const STORAGE_KEY = "subtitleSettings";

export const DEFAULT_PREFERENCES: AppPreferences = {
  theme: "light",
  displayLanguage: "en",
  fontSize: "24",
  showSource: true,
  showTranslated: true,
  autoScroll: true,
  sourceLanguage: "Vietnamese",
  targetLanguage: "English",
};

interface SettingsContextValue {
  preferences: AppPreferences;
  savePreferences: (preferences: AppPreferences) => void;
}

const SettingsContext = createContext<SettingsContextValue | null>(null);

function isDisplayLanguage(value: unknown): value is DisplayLanguage {
  return value === "vi" || value === "en" || value === "ja";
}

function readPreferences(): AppPreferences {
  const stored = localStorage.getItem(STORAGE_KEY);

  if (!stored) {
    return DEFAULT_PREFERENCES;
  }

  try {
    const parsed: unknown = JSON.parse(stored);

    if (
      typeof parsed !== "object" ||
      parsed === null ||
      Array.isArray(parsed)
    ) {
      return DEFAULT_PREFERENCES;
    }

    const saved = parsed as Record<string, unknown>;

    return {
      theme: saved.theme === "dark" ? "dark" : "light",
      displayLanguage: isDisplayLanguage(saved.displayLanguage)
        ? saved.displayLanguage
        : "en",
      fontSize:
        saved.fontSize === "16" ||
        saved.fontSize === "20" ||
        saved.fontSize === "24" ||
        saved.fontSize === "28"
          ? saved.fontSize
          : DEFAULT_PREFERENCES.fontSize,
      showSource:
        typeof saved.showSource === "boolean"
          ? saved.showSource
          : DEFAULT_PREFERENCES.showSource,
      showTranslated:
        typeof saved.showTranslated === "boolean"
          ? saved.showTranslated
          : DEFAULT_PREFERENCES.showTranslated,
      autoScroll:
        typeof saved.autoScroll === "boolean"
          ? saved.autoScroll
          : DEFAULT_PREFERENCES.autoScroll,
      sourceLanguage:
        typeof saved.sourceLanguage === "string"
          ? saved.sourceLanguage
          : DEFAULT_PREFERENCES.sourceLanguage,
      targetLanguage:
        typeof saved.targetLanguage === "string"
          ? saved.targetLanguage
          : DEFAULT_PREFERENCES.targetLanguage,
    };
  } catch (error) {
    console.error("Unable to read saved settings:", error);
    return DEFAULT_PREFERENCES;
  }
}

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [preferences, setPreferences] =
    useState<AppPreferences>(DEFAULT_PREFERENCES);

  useEffect(() => {
    try {
      const storedPreferences = readPreferences();
      startTransition(() => setPreferences(storedPreferences));
    } catch (error) {
      console.error("Unable to access saved settings:", error);
    }
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle(
      "dark",
      preferences.theme === "dark",
    );
    document.documentElement.lang = preferences.displayLanguage;
  }, [preferences.theme, preferences.displayLanguage]);

  const savePreferences = useCallback((next: AppPreferences) => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    setPreferences(next);
  }, []);

  const value = useMemo(
    () => ({ preferences, savePreferences }),
    [preferences, savePreferences],
  );

  return (
    <SettingsContext.Provider value={value}>
      {children}
    </SettingsContext.Provider>
  );
}

export function useAppSettings() {
  const context = useContext(SettingsContext);

  if (!context) {
    throw new Error("useAppSettings must be used within SettingsProvider");
  }

  return context;
}
