"use client";

import { useEffect, useState } from "react";
import { getLanguages } from "@/entities/language/api/language.api";
import type { Language } from "@/entities/language/model/language.types";

interface DefaultLanguageSettingsProps {
  sourceLanguage: string | null;
  targetLanguages: string[];
  interfaceLanguage: string;
  disabled?: boolean;
  onChange: (data: {
    defaultSourceLanguageCode?: string | null;
    defaultTargetLanguageCodes?: string[];
    interfaceLanguage?: string;
  }) => void;
}

export default function DefaultLanguageSettings({
  sourceLanguage,
  targetLanguages,
  interfaceLanguage,
  disabled = false,
  onChange,
}: DefaultLanguageSettingsProps) {
  const [languages, setLanguages] = useState<Language[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    getLanguages()
      .then((data) => {
        if (active) setLanguages(data);
      })
      .catch((err: unknown) => {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Failed to load languages"
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  function handleSourceChange(code: string) {
    onChange({
      defaultSourceLanguageCode: code || null,
      defaultTargetLanguageCodes: targetLanguages.filter(
        (target) => target !== code
      ),
    });
  }

  function handleTargetChange(code: string) {
    if (code === sourceLanguage) return;

    if (targetLanguages.includes(code)) {
      onChange({
        defaultTargetLanguageCodes: targetLanguages.filter(
          (target) => target !== code
        ),
      });
      return;
    }

    if (targetLanguages.length >= 2) return;

    onChange({
      defaultTargetLanguageCodes: [...targetLanguages, code],
    });
  }

  if (loading) {
    return <p className="text-sm text-slate-500">Loading languages...</p>;
  }

  if (error) {
    return <p className="text-sm text-red-600">{error}</p>;
  }

  return (
    <div className="space-y-5">
      <h3 className="text-sm font-semibold text-slate-900">
        Default Languages
      </h3>

      <div>
        <label
          htmlFor="interface-language"
          className="mb-2 block text-sm text-slate-700"
        >
          Interface Language
        </label>

        <select
          id="interface-language"
          value={interfaceLanguage}
          disabled={disabled}
          onChange={(event) =>
            onChange({ interfaceLanguage: event.target.value })
          }
          className="w-full rounded-xl border border-slate-300 bg-white p-3 disabled:opacity-50"
        >
          {languages.map((language) => (
            <option key={language.code} value={language.code}>
              {language.name}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label
          htmlFor="default-source-language"
          className="mb-2 block text-sm text-slate-700"
        >
          Default Source Language
        </label>

        <select
          id="default-source-language"
          value={sourceLanguage ?? ""}
          disabled={disabled}
          onChange={(event) =>
            handleSourceChange(event.target.value)
          }
          className="w-full rounded-xl border border-slate-300 bg-white p-3 disabled:opacity-50"
        >
          <option value="">No default language</option>
          {languages.map((language) => (
            <option key={language.code} value={language.code}>
              {language.name}
            </option>
          ))}
        </select>
      </div>

      <div>
        <p className="mb-2 text-sm text-slate-700">
          Default Target Languages (max 2)
        </p>

        <div className="flex flex-wrap gap-2">
          {languages
            .filter((language) => language.code !== sourceLanguage)
            .map((language) => {
              const selected = targetLanguages.includes(
                language.code
              );

              return (
                <button
                  key={language.code}
                  type="button"
                  disabled={
                    disabled ||
                    (!selected && targetLanguages.length >= 2)
                  }
                  onClick={() =>
                    handleTargetChange(language.code)
                  }
                  aria-pressed={selected}
                  className={`rounded-full border px-4 py-2 text-sm transition disabled:cursor-not-allowed disabled:opacity-40 ${
                    selected
                      ? "border-violet-600 bg-violet-100 text-violet-700"
                      : "border-slate-300 bg-white text-slate-700 hover:border-violet-400"
                  }`}
                >
                  {language.name}
                  {selected ? " ✓" : ""}
                </button>
              );
            })}
        </div>

        <p className="mt-2 text-xs text-slate-500">
          {targetLanguages.length}/2 languages selected
        </p>
      </div>
    </div>
  );
}