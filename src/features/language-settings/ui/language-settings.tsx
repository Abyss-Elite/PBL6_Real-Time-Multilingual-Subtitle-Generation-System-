
"use client";

import { useEffect, useRef, useState } from "react";
import { getLanguages } from "@/entities/language/api/language.api";
import type { Language } from "@/entities/language/model/language.types";

export default function LanguageSettings() {
  const [languages, setLanguages] = useState<Language[]>([]);
  const [sourceLanguage, setSourceLanguage] = useState("");
  const [targetLanguages, setTargetLanguages] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [isTargetOpen, setIsTargetOpen] = useState(false);

  const targetRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;

    async function loadLanguages() {
      try {
        const data = await getLanguages();

        if (!active) return;

        setLanguages(data);

        const defaultSource = data.find(
          (language) => language.code === "vi",
        );

        if (defaultSource) {
          setSourceLanguage(defaultSource.code);
        }
      } catch (error) {
        if (active) {
          setError(
            error instanceof Error
              ? error.message
              : "Failed to load languages.",
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadLanguages();

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        targetRef.current &&
        !targetRef.current.contains(event.target as Node)
      ) {
        setIsTargetOpen(false);
      }
    }

    document.addEventListener("mousedown", handleClickOutside);

    return () => {
      document.removeEventListener(
        "mousedown",
        handleClickOutside,
      );
    };
  }, []);

  function handleSourceChange(code: string) {
    setSourceLanguage(code);
    setTargetLanguages((previous) =>
      previous.filter((target) => target !== code),
    );
  }

  function handleTargetChange(code: string) {
    if (code === sourceLanguage) return;

    setTargetLanguages((previous) => {
      if (previous.includes(code)) {
        return previous.filter((target) => target !== code);
      }

      if (previous.length >= 2) return previous;

      return [...previous, code];
    });
  }

  function getLanguageName(code: string) {
    return languages.find((language) => language.code === code)?.name ?? code;
  }

  if (loading) {
    return <p className="p-6 text-gray-500">Loading languages...</p>;
  }

  if (error) {
    return <p className="p-6 text-red-500">{error}</p>;
  }

  return (
    <section className="w-full rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-5 flex items-center gap-3">
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width="22"
          height="22"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="text-violet-600"
        >
          <path d="M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z" />
          <path d="M19.4 15a1.7 1.7 0 0 0 .34 1.88l.06.06-2.12 2.12-.06-.06a1.7 1.7 0 0 0-1.88-.34 1.7 1.7 0 0 0-1.04 1.57V21h-3v-.77A1.7 1.7 0 0 0 10.66 18.7a1.7 1.7 0 0 0-1.88.34l-.06.06-2.12-2.12.06-.06A1.7 1.7 0 0 0 7 15.04a1.7 1.7 0 0 0-1.57-1.04H4.5v-3h.93A1.7 1.7 0 0 0 7 9.96a1.7 1.7 0 0 0-.34-1.88L6.6 8.02 8.72 5.9l.06.06a1.7 1.7 0 0 0 1.88.34A1.7 1.7 0 0 0 11.7 4.73V4h3v.73a1.7 1.7 0 0 0 1.04 1.57 1.7 1.7 0 0 0 1.88-.34l.06-.06 2.12 2.12-.06.06A1.7 1.7 0 0 0 19.4 9.96 1.7 1.7 0 0 0 20.97 11h.53v3h-.53A1.7 1.7 0 0 0 19.4 15Z" />
        </svg>

        <h2 className="text-lg font-bold text-slate-900">
          Language Settings
        </h2>
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <div>
          <label
            htmlFor="source-language"
            className="mb-2 block text-sm font-medium text-slate-900"
          >
            Source Language
          </label>

          <div className="relative">
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-violet-600"
            >
              <rect x="9" y="2" width="6" height="12" rx="3" />
              <path d="M5 10a7 7 0 0 0 14 0M12 17v5m-4 0h8" />
            </svg>

            <select
              id="source-language"
              value={sourceLanguage}
              onChange={(event) =>
                handleSourceChange(event.target.value)
              }
              className="h-12 w-full appearance-none rounded-xl border border-slate-300 bg-white pl-11 pr-10 text-sm text-slate-900 outline-none transition focus:border-violet-500 focus:ring-2 focus:ring-violet-100"
            >
              <option value="">Select source language</option>

              {languages.map((language) => (
                <option key={language.code} value={language.code}>
                  {language.name}
                </option>
              ))}
            </select>

            <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-600">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="m6 9 6 6 6-6" />
              </svg>
            </span>
          </div>
        </div>

        <div ref={targetRef} className="relative">
          <label className="mb-2 block text-sm font-medium text-slate-900">
            Target Languages{" "}
            <span className="font-normal text-slate-500">
              (multi-select)
            </span>
          </label>

          <button
            type="button"
            onClick={() => setIsTargetOpen((previous) => !previous)}
            aria-expanded={isTargetOpen}
            aria-haspopup="listbox"
            className="flex min-h-12 w-full items-center justify-between gap-2 rounded-xl border border-slate-300 bg-white px-3 py-2 text-left transition hover:border-violet-400 focus:outline-none focus:ring-2 focus:ring-violet-100"
          >
            <div className="flex flex-1 flex-wrap gap-2">
              {targetLanguages.length === 0 ? (
                <span className="text-sm text-slate-400">
                  Select target languages
                </span>
              ) : (
                targetLanguages.map((code) => (
                  <span
                    key={code}
                    className="inline-flex items-center gap-2 rounded-lg bg-violet-100 px-3 py-1.5 text-sm font-medium text-violet-700"
                  >
                    {getLanguageName(code)} ({code})
                    <span
                      role="button"
                      tabIndex={0}
                      aria-label={`Remove ${getLanguageName(code)}`}
                      onClick={(event) => {
                        event.stopPropagation();
                        handleTargetChange(code);
                      }}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          event.stopPropagation();
                          handleTargetChange(code);
                        }
                      }}
                      className="cursor-pointer text-violet-600 hover:text-violet-900"
                    >
                      ×
                    </span>
                  </span>
                ))
              )}
            </div>

            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              className={`shrink-0 text-slate-600 transition-transform ${
                isTargetOpen ? "rotate-180" : ""
              }`}
            >
              <path d="m6 9 6 6 6-6" />
            </svg>
          </button>

          {isTargetOpen && (
            <div className="absolute left-0 right-0 top-full z-20 mt-2 max-h-64 overflow-y-auto rounded-xl border border-slate-200 bg-white p-2 shadow-lg">
              {languages
                .filter(
                  (language) => language.code !== sourceLanguage,
                )
                .map((language) => {
                  const selected = targetLanguages.includes(
                    language.code,
                  );

                  const disabled =
                    !selected && targetLanguages.length >= 2;

                  return (
                    <button
                      key={language.code}
                      type="button"
                      disabled={disabled}
                      onClick={() =>
                        handleTargetChange(language.code)
                      }
                      className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm transition ${
                        selected
                          ? "bg-violet-50 text-violet-700"
                          : "text-slate-700 hover:bg-slate-50"
                      } ${disabled ? "cursor-not-allowed opacity-40" : ""}`}
                    >
                      <span>
                        {language.name}
                      </span>
                      {selected && (
                        <span className="font-bold text-violet-600">
                          ✓
                        </span>
                      )}
                    </button>
                  );
                })}

              <p className="border-t border-slate-100 px-3 pt-2 text-xs text-slate-500">
                {targetLanguages.length}/2 languages selected
              </p>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
