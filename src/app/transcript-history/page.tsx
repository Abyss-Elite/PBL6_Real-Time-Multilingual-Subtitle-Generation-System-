"use client";

import { useEffect, useMemo, useState } from "react";
import { DashboardLayout } from "@/widgets/dashboard/DashboardLayout";
import {
  getTranscriptDetail,
  getTranscriptHistory,
  deleteTranscriptHistory,
  updateTranscriptHistory,
  getTranscriptMedia,
  type HistoryItem,
} from "@/features/transcript/api/transcript-history.api";
import { AUTH_SESSION_CHANGED_EVENT } from "@/lib/api/client";
import { translate } from "@/shared/i18n";
import { useAppSettings } from "@/shared/settings/SettingsProvider";
import { BookPlus, FileText, Mic, Search } from "lucide-react";
import { VocabularyAnalyzeDialog } from "@/features/vocabulary/ui/VocabularyAnalyzeDialog";
import { SegmentedText } from "@/features/vocabulary/ui/SegmentedText";

interface Translation {
  id: string;
  languageCode: string;
  languageName: string;
  text: string;
  modelName: string | null;
}

interface TranscriptSegment {
  id: string;
  sequenceNumber: number;
  text: string;
  startMs: number | null;
  endMs: number | null;
  confidence: number | null;
  translations: Translation[];
}

interface TranscriptDetail {
  id: string;
  title: string | null;
  status: string;

  sourceLanguage: HistoryItem["sourceLanguage"];

  targetLanguages: HistoryItem["targetLanguages"];

  startedAt: string | null;
  endedAt: string | null;
  createdAt: string;
  media: HistoryItem["media"];

  segments: TranscriptSegment[];
}

function formatDate(date: string | null, locale: string) {
  if (!date) {
    return "-";
  }

  return new Intl.DateTimeFormat(locale, {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(date));
}

function formatTime(date: string | null, locale: string) {
  if (!date) {
    return "-";
  }

  return new Intl.DateTimeFormat(locale, {
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(date));
}

function formatDuration(seconds: number | null) {
  if (seconds === null) {
    return "-";
  }

  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;

  if (minutes === 0) {
    return `${remainingSeconds}s`;
  }

  return `${minutes}m ${remainingSeconds}s`;
}

function formatSegmentTime(milliseconds: number | null) {
  if (milliseconds === null) {
    return "";
  }

  const totalSeconds = Math.floor(milliseconds / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;

  return `${String(minutes).padStart(2, "0")}:${String(
    seconds,
  ).padStart(2, "0")}`;
}

function getLanguageFlag(code: string) {
  const flags: Record<string, string> = {
    en: "🇺🇸",
    vi: "🇻🇳",
    ja: "🇯🇵",
    ko: "🇰🇷",
    zh: "🇨🇳",
    fr: "🇫🇷",
    de: "🇩🇪",
    es: "🇪🇸",
  };

  return flags[code.toLowerCase()] || "🌐";
}

function localizedLanguageName(code: string, fallback: string, locale: "vi" | "en" | "ja") {
  const names: Record<string, [string, string, string]> = {
    vi: ["Tiếng Việt", "Vietnamese", "ベトナム語"],
    en: ["Tiếng Anh", "English", "英語"],
    ja: ["Tiếng Nhật", "Japanese", "日本語"],
  };
  const index = locale === "vi" ? 0 : locale === "ja" ? 2 : 1;
  return names[code.toLowerCase()]?.[index] || fallback;
}

function getStatusLabel(status: string, t: (key: Parameters<typeof translate>[1]) => string) {
  const statusKeys = {
    created: "sessionStatusCreated",
    active: "sessionStatusActive",
    paused: "sessionStatusPaused",
    stopping: "sessionStatusStopping",
    completed: "sessionStatusCompleted",
    failed: "sessionStatusFailed",
  } as const;
  return Object.prototype.hasOwnProperty.call(statusKeys, status)
    ? t(statusKeys[status as keyof typeof statusKeys])
    : status;
}

export default function TranscriptHistoryPage() {
  const { preferences } = useAppSettings();
  const t = (key: Parameters<typeof translate>[1]) =>
    translate(preferences.displayLanguage, key);
  const [items, setItems] = useState<HistoryItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(
    null,
  );
  const [selectedDetail, setSelectedDetail] =
    useState<TranscriptDetail | null>(null);
  const [mediaUrl, setMediaUrl] = useState<string | null>(null);
  const [mediaLoading, setMediaLoading] = useState(false);
  const [mediaError, setMediaError] = useState("");

  const [search, setSearch] = useState("");
  const [languageFilter, setLanguageFilter] =
    useState("all");

  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] =
    useState(false);
  const [error, setError] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [vocabularyTarget, setVocabularyTarget] = useState<{ term: string; context: string; segmentId: string; source: string; target: string } | null>(null);

  async function saveTitle(id: string) {
    const title = editTitle.trim();
    if (!title) { setError("Session title cannot be empty."); return; }
    setBusyId(id);
    try {
      await updateTranscriptHistory(id, title);
      setItems((current) => current.map((item) => item.id === id ? { ...item, title } : item));
      setSelectedDetail((current) => current?.id === id ? { ...current, title } : current);
      setEditingId(null);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update session title.");
    } finally { setBusyId(null); }
  }

  async function removeSession(id: string) {
    setBusyId(id);
    try {
      await deleteTranscriptHistory(id);
      const remaining = items.filter((item) => item.id !== id);
      setItems(remaining);
      if (selectedId === id) {
        setSelectedId(remaining[0]?.id ?? null);
        setSelectedDetail(null);
      }
      setError("");
      setDeleteId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to delete session.");
    } finally { setBusyId(null); }
  }

  // Load danh sách lịch sử
  useEffect(() => {
    let ignore = false;
    let requestId = 0;

    async function fetchHistory() {
      const currentRequestId = ++requestId;
      setLoading(true);
      setError("");
      setItems([]);
      setSelectedId(null);
      setSelectedDetail(null);
      try {
        const data = await getTranscriptHistory();

        if (!ignore && currentRequestId === requestId) {
          setItems(data);
          setSelectedId(data[0]?.id ?? null);
        }
      } catch (error) {
        if (!ignore && currentRequestId === requestId) {
          setItems([]);
          setError(
            error instanceof Error
              ? error.message
              : "Unable to load transcript history",
          );
        }
      } finally {
        if (!ignore && currentRequestId === requestId) {
          setLoading(false);
        }
      }
    }

    void fetchHistory();
    window.addEventListener(AUTH_SESSION_CHANGED_EVENT, fetchHistory);
    const handleStorageChange = (event: StorageEvent) => {
      if (event.key === "accessToken") void fetchHistory();
    };
    window.addEventListener("storage", handleStorageChange);

    return () => {
      ignore = true;
      window.removeEventListener(AUTH_SESSION_CHANGED_EVENT, fetchHistory);
      window.removeEventListener("storage", handleStorageChange);
    };
  }, []);

  // Load chi tiết khi chọn session
  useEffect(() => {
    if (!selectedId) {
      return;
    }

    let ignore = false;

    async function fetchDetail() {
      try {
        setDetailLoading(true);
        setError("");

        const data =
          await getTranscriptDetail<TranscriptDetail>(selectedId ?? "");

        if (!ignore) {
          setSelectedDetail(data);
        }
      } catch (error) {
        if (!ignore) {
          setError(
            error instanceof Error
              ? error.message
              : "Unable to load transcript detail",
          );
        }
      } finally {
        if (!ignore) {
          setDetailLoading(false);
        }
      }
    }

    void fetchDetail();

    return () => {
      ignore = true;
    };
  }, [selectedId]);

  useEffect(() => {
    const media = selectedDetail?.media;
    if (!media) {
      setMediaUrl(null);
      setMediaError("");
      setMediaLoading(false);
      return;
    }

    const controller = new AbortController();
    let objectUrl: string | null = null;
    setMediaUrl(null);
    setMediaError("");
    setMediaLoading(true);

    void getTranscriptMedia(media, controller.signal)
      .then((blob) => {
        if (controller.signal.aborted) return;
        objectUrl = URL.createObjectURL(blob);
        setMediaUrl(objectUrl);
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setMediaError(
          error instanceof Error ? error.message : "Unable to load media file.",
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setMediaLoading(false);
      });

    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [selectedDetail?.media?.kind, selectedDetail?.media?.jobId]);

  // Danh sách ngôn ngữ dùng cho filter
  const languages = useMemo(() => {
    const map = new Map<string, string>();

    for (const item of items) {
      if (item.sourceLanguage) {
        map.set(
          item.sourceLanguage.code,
          item.sourceLanguage.name,
        );
      }

      for (const language of item.targetLanguages) {
        map.set(language.code, language.name);
      }
    }

    return Array.from(map.entries()).map(
      ([code, name]) => ({
        code,
        name,
      }),
    );
  }, [items]);
  const hasSelectedMedia = Boolean(selectedDetail?.media);

  // Tìm kiếm và filter
  const filteredItems = useMemo(() => {
    const keyword = search.trim().toLowerCase();

    return items.filter((item) => {
      const matchesSearch =
        !keyword ||
        item.title
          ?.toLowerCase()
          .includes(keyword) ||
        item.sourceLanguage?.name
          .toLowerCase()
          .includes(keyword) ||
        item.targetLanguages.some((language) =>
          language.name
            .toLowerCase()
            .includes(keyword),
        );

      const matchesLanguage =
        languageFilter === "all" ||
        item.sourceLanguage?.code ===
          languageFilter ||
        item.targetLanguages.some(
          (language) =>
            language.code === languageFilter,
        );

      return matchesSearch && matchesLanguage;
    });
  }, [items, search, languageFilter]);

  return (
    <DashboardLayout>
      <div className={`mx-auto ${hasSelectedMedia ? "max-w-screen-2xl" : "max-w-7xl"}`}>
        {/* Page header */}
        <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <p className="text-sm text-slate-400">
              {t("learningHistory")}
            </p>

            <h1 className="mt-1 text-2xl font-bold text-slate-800">
              {t("transcriptHistory")}
            </h1>

            <p className="mt-2 text-sm text-slate-500">
              {t("reviewSessions")}
            </p>
          </div>

        </div>

        <div className={`grid grid-cols-1 gap-6 xl:min-h-[24rem] ${
          hasSelectedMedia
            ? "xl:h-[calc(100dvh-9rem)] xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]"
            : "xl:h-[calc(100dvh-14rem)] xl:grid-cols-[minmax(0,1.25fr)_minmax(360px,0.75fr)]"
        }`}>
          {/* LEFT: History list */}
          <div className="flex min-h-0 flex-col overflow-hidden rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
            <div className="mb-5 shrink-0">
              <h2 className="font-semibold text-slate-800">
                {t("transcriptHistory")}
              </h2>

              <p className="mt-1 text-sm text-slate-400">
                {(items.length === 1 ? t("sessionFound") : t("sessionsFound"))
                  .replace("{count}", String(items.length))}
              </p>
            </div>

            {/* Search and filter */}
            <div className="mb-5 flex shrink-0 flex-col gap-3 sm:flex-row">
              <div className="relative flex-1">
                <Search aria-hidden="true" size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />

                <input
                  type="text"
                  value={search}
                  onChange={(event) =>
                    setSearch(event.target.value)
                  }
                  placeholder={t("searchSession")}
                  className="w-full rounded-xl border border-slate-200 py-2.5 pl-9 pr-4 text-sm text-slate-700 outline-none transition placeholder:text-slate-400 focus:border-[#5B7CFA]"
                />
              </div>

              <select
                value={languageFilter}
                onChange={(event) =>
                  setLanguageFilter(
                    event.target.value,
                  )
                }
                className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-600 outline-none focus:border-[#5B7CFA]"
              >
                <option value="all">
                  {t("allLanguages")}
                </option>

                {languages.map((language) => (
                  <option
                    key={language.code}
                    value={language.code}
                  >
                    {getLanguageFlag(language.code)}{" "}
                    {language.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Table header */}
            <div className={`hidden shrink-0 grid-cols-[minmax(180px,1.5fr)_1fr_100px_100px_auto] gap-4 border-b border-slate-100 px-3 pb-3 text-xs font-medium text-slate-400 ${
              hasSelectedMedia ? "" : "md:grid"
            }`}>
              <span>{t("session")}</span>
              <span>{t("languages")}</span>
              <span>{t("date")}</span>
              <span>{t("status")}</span>
              <span>{t("actions")}</span>
            </div>

            {/* Loading */}
            {loading && (
              <div className="flex min-h-64 items-center justify-center">
                <p className="text-sm text-slate-400">
                  {t("loadingHistory")}
                </p>
              </div>
            )}

            {/* Error */}
            {!loading && error && (
              <div className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-600">
                {error}
              </div>
            )}

            {/* Empty */}
            {!loading &&
              !error &&
              filteredItems.length === 0 && (
                <div className="flex min-h-64 flex-col items-center justify-center text-center">
                  <FileText aria-hidden="true" size={30} className="text-slate-400" />

                  <p className="mt-3 font-medium text-slate-600">
                    {t("noHistory")}
                  </p>

                  <p className="mt-1 text-sm text-slate-400">
                    {t("completedSessions")}
                  </p>
                </div>
              )}

            {/* History items */}
            <div className="max-h-[50vh] flex-none divide-y divide-slate-100 overflow-y-auto overscroll-contain xl:max-h-none xl:min-h-0 xl:flex-1">
              {filteredItems.map((item) => {
                const isSelected =
                  item.id === selectedId;

                return (
                  <div
                    key={item.id}
                    className={`group grid grid-cols-1 gap-3 rounded-xl border border-transparent px-3 py-4 transition-colors duration-200 ${
                      hasSelectedMedia
                        ? "md:grid-cols-1"
                        : "md:grid-cols-[minmax(180px,1.5fr)_1fr_100px_100px_auto] md:items-center md:gap-4"
                    } ${
                      isSelected
                        ? "border-[#E5EAFF] bg-[#F7F9FF]"
                        : "hover:border-slate-200 hover:bg-slate-50/70 dark:hover:border-slate-700 dark:hover:bg-slate-800/30"
                    }`}
                  >
                    {/* Session */}
                    <div>
                      <button type="button" onClick={() => setSelectedId(item.id)} className="block w-full truncate text-left text-sm font-semibold text-slate-700">
                        {item.title || t("untitledSession")}
                      </button>

                      <p className="mt-1 text-xs text-slate-400 dark:group-hover:text-slate-300">
                        {item.segmentCount} {t("segments")}
                        {" · "}
                        {formatDuration(
                          item.durationSeconds,
                        )}
                      </p>
                      {item.media && (
                        <p className="mt-1 truncate text-xs text-indigo-600" title={item.media.fileName}>
                          {item.media.kind === "audio" ? t("audioFile") : t("videoFile")} · {item.media.fileName}
                        </p>
                      )}
                    </div>
                    {/* Languages */}
                    <div className="flex flex-wrap items-center gap-1 text-xs text-slate-500 ">
                      {item.sourceLanguage && (
                        <>
                          <span>
                            {getLanguageFlag(
                              item.sourceLanguage
                                .code,
                            )}
                          </span>

                          <span>
                            {
                              localizedLanguageName(item.sourceLanguage.code, item.sourceLanguage.nativeName || item.sourceLanguage.name, preferences.displayLanguage)
                            }
                          </span>

                          <span className="mx-1 text-slate-300">
                            →
                          </span>
                        </>
                      )}

                      {item.targetLanguages.map(
                        (language, index) => (
                          <span
                            key={language.code}
                          >
                            {index > 0 && ", "}
                            {getLanguageFlag(
                              language.code,
                            )}{" "}
                            {localizedLanguageName(language.code, language.nativeName || language.name, preferences.displayLanguage)}
                          </span>
                        ),
                      )}
                    </div>

                    {/* Date */}
                    <div className="text-xs text-slate-500">
                      <p>
                        {formatDate(
                          item.startedAt ||
                            item.createdAt,
                          preferences.displayLanguage,
                        )}
                      </p>

                      <p className="mt-1 text-slate-400">
                        {formatTime(
                          item.startedAt ||
                            item.createdAt,
                          preferences.displayLanguage,
                        )}
                      </p>
                    </div>

                    {/* Status */}
                    <div>
                      <span
                        className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${
                          item.status ===
                          "completed"
                            ? "bg-green-50 text-green-600"
                            : item.status ===
                                "failed"
                              ? "bg-red-50 text-red-500"
                              : "bg-amber-50 text-amber-600"
                        }`}
                      >
                        {getStatusLabel(item.status, t)}
                      </span>
                    </div>
                    <div className="flex gap-2 md:flex-col xl:flex-row">
                      <button type="button" disabled={busyId === item.id} onClick={() => { setEditingId(item.id); setEditTitle(item.title || ""); }} className="rounded-lg border border-slate-200 px-2 py-1 text-xs text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 dark:hover:bg-slate-800 dark:hover:text-slate-100">{t("edit")}</button>
                      <button type="button" disabled={busyId === item.id} onClick={() => setDeleteId(item.id)} className="rounded-lg border border-red-100 px-2 py-1 text-xs text-red-600 transition-colors hover:bg-red-50 hover:text-red-700 dark:border-red-900 dark:text-red-300 dark:hover:bg-red-950/60 dark:hover:text-red-200">{t("delete")}</button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* RIGHT: Session detail */}
          <div className="flex min-h-0 min-w-0 flex-col overflow-hidden rounded-2xl border border-slate-100 bg-white p-5 text-slate-900 shadow-sm">
            <div className="min-w-0 shrink-0 border-b border-slate-100 pb-5">
              <p className="text-xs font-medium text-slate-400">
                {t("sessionDetails")}
              </p>

              {selectedDetail && (
                <>
                  <h2 className="mt-2 min-w-0 break-words text-lg font-bold text-slate-900 [overflow-wrap:anywhere] dark:text-white">
                    {selectedDetail.title || t("untitledSession")}
                  </h2>

                  <div className="mt-3 flex flex-wrap gap-2">
                    {selectedDetail.sourceLanguage && (
                      <span className="rounded-lg bg-indigo-50 px-2.5 py-1 text-xs text-indigo-700">
                        {getLanguageFlag(
                          selectedDetail
                            .sourceLanguage.code,
                        )}{" "}
                        {
                          localizedLanguageName(selectedDetail.sourceLanguage.code, selectedDetail.sourceLanguage.nativeName || selectedDetail.sourceLanguage.name, preferences.displayLanguage)
                        }
                      </span>
                    )}

                    {selectedDetail.targetLanguages.map(
                      (language) => (
                        <span
                          key={language.code}
                          className="rounded-lg bg-slate-50 px-2.5 py-1 text-xs text-slate-600"
                        >
                          →{" "}
                          {getLanguageFlag(
                            language.code,
                          )}{" "}
                          {localizedLanguageName(language.code, language.nativeName || language.name, preferences.displayLanguage)}
                        </span>
                      ),
                    )}
                  </div>
                </>
              )}
            </div>

            {selectedDetail?.media && !detailLoading && (
              <div className="mt-4 shrink-0 rounded-xl border border-slate-200 bg-slate-50 p-3">
                <p className="mb-2 truncate text-sm font-medium text-slate-700" title={selectedDetail.media.fileName}>
                  {selectedDetail.media.kind === "audio" ? t("audioFile") : t("videoFile")} · {selectedDetail.media.fileName}
                </p>
                {mediaLoading && <p className="text-sm text-slate-500">{t("loadingMedia")}</p>}
                {mediaError && <p role="alert" className="text-sm text-red-600">{mediaError}</p>}
                {mediaUrl && selectedDetail.media.kind === "audio" && (
                  <audio controls preload="metadata" src={mediaUrl} className="w-full" />
                )}
                {mediaUrl && selectedDetail.media.kind === "video" && (
                  <video controls preload="metadata" src={mediaUrl} className="max-h-72 w-full rounded-lg bg-black" />
                )}
              </div>
            )}

            {/* Detail loading */}
            {detailLoading && (
              <div className="flex min-h-40 flex-1 items-center justify-center">
                <p className="text-sm text-slate-400">
                  {t("loadingTranscript")}
                </p>
              </div>
            )}

            {/* No selected session */}
            {!detailLoading &&
              !selectedDetail && (
                <div className="flex min-h-40 flex-1 flex-col items-center justify-center text-center">
                  <Mic aria-hidden="true" size={30} className="text-slate-400" />

                  <p className="mt-3 text-sm text-slate-400">
                    {t("selectSession")}
                  </p>
                </div>
              )}

            {/* Transcript */}
            {!detailLoading &&
              selectedDetail && (
                <div style={{ fontSize: `${preferences.fontSize}px` }} className="mt-5 max-h-[60vh] flex-none space-y-4 overflow-y-auto overscroll-contain pr-1 xl:min-h-0 xl:max-h-none xl:flex-1">
                  {!preferences.showSource && !preferences.showTranslated && <p className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-center text-sm text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">{preferences.displayLanguage === "vi" ? "Transcript đang bị ẩn theo cài đặt hiển thị." : preferences.displayLanguage === "ja" ? "文字起こしは表示設定で非表示になっています。" : "Transcript is hidden by your display settings."}</p>}
                  {selectedDetail.segments.map(
                    (segment) => (
                      <div
                        key={segment.id}
                        className="rounded-xl border border-slate-100 bg-slate-50 p-4 text-slate-900"
                      >
                        <div className="mb-2 flex items-center justify-between">
                          <span className="text-xs font-medium text-[#5B7CFA]">
                            {formatSegmentTime(
                              segment.startMs,
                            )}
                          </span>

                          <div className="flex items-center gap-2"><span className="text-xs text-slate-500 dark:text-slate-400">#{segment.sequenceNumber}</span><button type="button" onClick={() => { const selected = window.getSelection()?.toString().trim(); const source = selectedDetail.sourceLanguage?.code || languages[0]?.code || ""; const target = segment.translations[0]?.languageCode || languages.find((language) => language.code !== source)?.code || ""; setVocabularyTarget({ term: selected || segment.text, context: segment.text, segmentId: segment.id, source, target }); }} className="flex items-center gap-1 rounded-lg border border-indigo-200 bg-white px-2 py-1 text-xs font-medium text-indigo-700 hover:bg-indigo-50"><BookPlus size={13}/> {preferences.displayLanguage === "vi" ? "Thêm từ vựng" : preferences.displayLanguage === "ja" ? "単語を追加" : "Add vocabulary"}</button></div>
                        </div>

                        {/* Original text */}
                        {preferences.showSource && (
                          <p
                            style={{ fontSize: `${preferences.fontSize}px` }}
                            className="leading-6 text-slate-800 dark:text-slate-100"
                          >
                            <SegmentedText
                              text={segment.text}
                              languageCode={selectedDetail.sourceLanguage?.code || "und"}
                              onSelect={(term) => {
                                const source = selectedDetail.sourceLanguage?.code || languages[0]?.code || "";
                                const target = segment.translations[0]?.languageCode ||
                                  languages.find((language) => language.code !== source)?.code || "";

                                setVocabularyTarget({
                                  term,
                                  context: segment.text,
                                  segmentId: segment.id,
                                  source,
                                  target,
                                });
                              }}
                            />
                          </p>
                        )}

                        {/* Translations */}
                        {preferences.showTranslated && segment.translations.length >
                          0 && (
                          <div className="mt-3 space-y-2 border-t border-slate-200 pt-3">
                            {segment.translations.map(
                              (translation) => (
                                <div
                                  key={
                                    translation.id
                                  }
                                >
                                  <p className="leading-6 text-slate-800 dark:text-slate-100">
                                    {getLanguageFlag(
                                      translation.languageCode,
                                    )}{" "}
                                    {
                                      localizedLanguageName(translation.languageCode, translation.languageName, preferences.displayLanguage)
                                    }
                                  </p>

                                  <p style={{ fontSize: `${preferences.fontSize}px` }} className="leading-6 text-slate-900 dark:text-slate-100">
                                    <SegmentedText text={translation.text} languageCode={translation.languageCode} onSelect={(term) => setVocabularyTarget({ term, context: segment.text, segmentId: segment.id, source: translation.languageCode, target: selectedDetail.sourceLanguage?.code || languages.find((language) => language.code !== translation.languageCode)?.code || "" })}/>
                                  </p>
                                </div>
                              ),
                            )}
                          </div>
                        )}
                      </div>
                    ),
                  )}

                  {selectedDetail.segments.length ===
                    0 && (
                    <p className="py-10 text-center text-sm text-slate-400">
                      {t("noSegments")}
                    </p>
                  )}
                </div>
              )}

          </div>
        </div>
      </div>
      {editingId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setEditingId(null); }}>
          <section role="dialog" aria-modal="true" aria-labelledby="edit-session-title" style={{ fontSize: `${preferences.fontSize}px` }} className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-slate-900 shadow-xl dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100">
            <h2 id="edit-session-title" className="text-lg font-semibold text-slate-900">{t("editSession")}</h2>
            <label htmlFor="session-title" className="mt-5 block text-sm font-medium text-slate-700">{t("sessionTitle")}</label>
            <input id="session-title" autoFocus value={editTitle} maxLength={255} onChange={(event) => setEditTitle(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") void saveTitle(editingId); }} className="mt-2 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-slate-800 outline-none focus:border-violet-500 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100" />
            {error && <p role="alert" className="mt-2 text-sm text-red-600">{error}</p>}
            <div className="mt-6 flex justify-end gap-3">
              <button type="button" onClick={() => setEditingId(null)} className="rounded-xl border border-slate-300 px-4 py-2 text-sm text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white">{t("cancel")}</button>
              <button type="button" disabled={!editTitle.trim() || busyId === editingId} onClick={() => void saveTitle(editingId)} className="rounded-xl bg-violet-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{busyId === editingId ? t("saving") : t("save")}</button>
            </div>
          </section>
        </div>
      )}
      {deleteId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <section role="alertdialog" aria-modal="true" aria-labelledby="delete-session-title" style={{ fontSize: `${preferences.fontSize}px` }} className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-slate-900 shadow-xl dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100">
            <h2 id="delete-session-title" className="text-lg font-semibold text-slate-900">{t("deleteSession")}</h2>
            <p className="mt-2 text-sm text-slate-500">{t("deleteSessionDescription")}</p>
            <div className="mt-6 flex justify-end gap-3">
              <button type="button" onClick={() => setDeleteId(null)} className="rounded-xl border border-slate-300 px-4 py-2 text-sm text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white">{t("cancel")}</button>
              <button type="button" disabled={busyId === deleteId} onClick={() => void removeSession(deleteId)} className="rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{busyId === deleteId ? t("deleting") : t("delete")}</button>
            </div>
          </section>
        </div>
      )}
      {vocabularyTarget && selectedDetail && languages.length > 1 && <VocabularyAnalyzeDialog initialTerm={vocabularyTarget.term} context={vocabularyTarget.context} languages={languages} initialSource={vocabularyTarget.source} initialTarget={vocabularyTarget.target} sessionId={selectedDetail.id} segmentId={vocabularyTarget.segmentId} onClose={() => setVocabularyTarget(null)}/>}
    </DashboardLayout>
  );
}
