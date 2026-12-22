"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Activity, AudioLines, BookPlus, Clipboard, Download, FileAudio, LoaderCircle, Play, Search, UploadCloud, X } from "lucide-react";
import { DashboardLayout } from "@/widgets/dashboard/DashboardLayout";
import { getLanguages } from "@/entities/language/api/language.api";
import type { Language } from "@/entities/language/model/language.types";
import { audioFileUrl, cancelAudioJob, getAudioJob, getAudioResult, retryAudioJob, uploadAudioJob, type AudioJob, type AudioResult } from "@/features/audio-translation/api/audio-jobs.api";
import { VocabularyAnalyzeDialog } from "@/features/vocabulary/ui/VocabularyAnalyzeDialog";
import { SegmentedText } from "@/features/vocabulary/ui/SegmentedText";
import { useAppSettings } from "@/shared/settings/SettingsProvider";

const ACCEPT = ".wav,.mp3,.m4a,.flac,.mp4,.mov,.mkv,.webm,audio/wav,audio/mpeg,audio/mp4,audio/flac,video/mp4,video/quicktime,video/x-matroska,video/webm";
const MAX_SIZE = 50 * 1024 * 1024;

function stamp(ms: number | null) {
  if (ms === null) return "--:--";
  const seconds = Math.floor(ms / 1000);
  return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
}
function saveText(text: string, filename: string, mime: string) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([text], { type: mime }));
  link.download = filename;
  link.click();
  URL.revokeObjectURL(link.href);
}

function localizedLanguageName(code: string, name: string, locale: "vi" | "en" | "ja") {
  const names: Record<string, [string, string, string]> = {
    en: ["Tiếng Anh", "English", "英語"], ja: ["Tiếng Nhật", "Japanese", "日本語"], vi: ["Tiếng Việt", "Vietnamese", "ベトナム語"],
  };
  return names[code.toLowerCase()]?.[locale === "vi" ? 0 : locale === "ja" ? 2 : 1] || name;
}

function AudioJobTranslationContent() {
  const { preferences } = useAppSettings();
  const copy = preferences.displayLanguage === "vi" ? { title: "Dịch audio hoặc video", intro: "Tải tệp lên để BE2 tách âm thanh, chuẩn hóa PCM rồi gửi chunk đến BE1; transcript và bản dịch được lưu vào lịch sử phiên.", source: "Tệp media", config: "Cấu hình dịch", configHint: "Chọn một hoặc nhiều ngôn ngữ đích.", auto: "Tự nhận diện ngôn ngữ nguồn", sourceLang: "Ngôn ngữ nguồn", targetLang: "Ngôn ngữ đích", upload: "Tải lên và dịch", uploading: "Đang tải", choose: "Chọn file", drop: "Kéo thả audio vào đây", or: "hoặc chọn file từ máy tính", result: "Kết quả dịch", search: "Tìm trong transcript và bản dịch", original: "Transcript gốc", allSpeakers: "Tất cả", speakerFilter: "Lọc người nói", cancel: "Hủy job", retry: "Thử lại", newJob: "Job mới", completed: "Kết quả dịch", failed: "Xử lý chưa thành công", processing: "Đang xử lý audio", waiting: "Đang chờ BE1 xử lý và gửi transcript về.", cancelNotice: "Đã hủy job.", hidden: "Transcript và bản dịch đang bị ẩn theo cài đặt hiển thị.", limits: "Audio: WAV, MP3, M4A, FLAC · Video: MP4, MOV, MKV, WebM · tối đa 50 MB / 2 giờ", footer: "File được lưu riêng theo tài khoản. Ngôn ngữ đích khả dụng phụ thuộc danh sách ngôn ngữ BE1 hỗ trợ.", job: "Job", noMatch: "Không tìm thấy segment phù hợp.", emptyResult: "BE1 chưa gửi segment nào về.", sourcePrefix: "Gốc:", analyzeSegment: "Phân tích cả segment", removeFile: "Xóa file đã chọn", printTitle: "Bản chép lời", addVocabulary: "Thêm từ vựng" } : preferences.displayLanguage === "ja" ? { title: "音声・動画を翻訳", intro: "ファイルをアップロードするとBE2が音声を抽出してPCMに変換し、BE1へチャンク送信します。文字起こしと翻訳はセッション履歴に保存されます。", source: "メディアファイル", config: "翻訳設定", configHint: "翻訳先の言語を1つ以上選択してください。", auto: "ソース言語を自動検出", sourceLang: "ソース言語", targetLang: "翻訳先言語", upload: "アップロードして翻訳", uploading: "アップロード中", choose: "ファイルを選択", drop: "音声をここにドロップ", or: "またはコンピューターから選択", result: "翻訳結果", search: "文字起こしと翻訳を検索", original: "元の文字起こし", allSpeakers: "すべて", speakerFilter: "話者で絞り込む", cancel: "ジョブをキャンセル", retry: "再試行", newJob: "新しいジョブ", completed: "翻訳結果", failed: "処理に失敗しました", processing: "音声を処理中", waiting: "BE1で処理し、文字起こしを返すのを待っています。", cancelNotice: "ジョブをキャンセルしました。", hidden: "文字起こしと翻訳は表示設定で非表示になっています。", limits: "音声: WAV、MP3、M4A、FLAC · 動画: MP4、MOV、MKV、WebM · 最大50 MB / 2時間", footer: "ファイルはアカウントごとに保存されます。利用できる翻訳先言語はBE1の対応状況によります。", job: "ジョブ", noMatch: "該当するセグメントが見つかりません。", emptyResult: "BE1からセグメントが返されていません。", sourcePrefix: "原文:", analyzeSegment: "セグメント全体を分析", removeFile: "選択したファイルを削除", printTitle: "文字起こし", addVocabulary: "単語を追加" } : { title: "Translate audio or video", intro: "Upload a file for BE2 to extract and normalize its audio before sending chunks to BE1. The transcript and translations are saved to the session history.", source: "Media file", config: "Translation settings", configHint: "Choose one or more target languages.", auto: "Detect source language automatically", sourceLang: "Source language", targetLang: "Target languages", upload: "Upload and translate", uploading: "Uploading", choose: "Choose file", drop: "Drop audio here", or: "or choose a file from your computer", result: "Translation result", search: "Search transcript and translations", original: "Original transcript", allSpeakers: "All", speakerFilter: "Filter speaker", cancel: "Cancel job", retry: "Retry", newJob: "New job", completed: "Translation result", failed: "Processing failed", processing: "Processing audio", waiting: "Waiting for BE1 to process the audio and return the transcript.", cancelNotice: "Job cancelled.", hidden: "Transcript and translations are hidden by your display settings.", limits: "Audio: WAV, MP3, M4A, FLAC · Video: MP4, MOV, MKV, WebM · up to 50 MB / 2 hours", footer: "Files are stored separately per account. Available target languages depend on BE1 support.", job: "Job", noMatch: "No matching segments found.", emptyResult: "BE1 has not returned any segments.", sourcePrefix: "Source:", analyzeSegment: "Analyze full segment", removeFile: "Remove selected file", printTitle: "Transcript", addVocabulary: "Add vocabulary" };
  const inputRef = useRef<HTMLInputElement>(null);
  const mediaRef = useRef<HTMLMediaElement>(null);
  const resultEndRef = useRef<HTMLDivElement>(null);
  const [languages, setLanguages] = useState<Language[]>([]);
  const [file, setFile] = useState<File | null>(null);
  const [source, setSource] = useState("");
  const [targets, setTargets] = useState<string[]>([]);
  const [autoDetect, setAutoDetect] = useState(true);
  const [job, setJob] = useState<AudioJob | null>(null);
  const [result, setResult] = useState<AudioResult | null>(null);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [search, setSearch] = useState("");
  const [languageFilter, setLanguageFilter] = useState("");
  const [speakerFilter, setSpeakerFilter] = useState("");
  const [audioUrl, setAudioUrl] = useState("");
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [vocabularyTarget, setVocabularyTarget] = useState<{ term: string; context: string; segmentId: string; source: string; target: string } | null>(null);

  useEffect(() => { getLanguages().then((items) => { setLanguages(items); if (items.length) { setSource(items[0].code); setTargets(items.length > 1 ? [items[1].code] : []); } }).catch((err) => setError(err instanceof Error ? err.message : "Không tải được ngôn ngữ.")); }, []);
  useEffect(() => {
    if (!job || !["queued", "uploading", "processing"].includes(job.status)) return;
    const timer = window.setInterval(async () => {
      try {
        const next = await getAudioJob(job.id, job.mediaKind || "audio");
        setJob(next);
        if (next.status === "completed") setResult(await getAudioResult(job.id, job.mediaKind || "audio"));
      } catch (err) { setError(err instanceof Error ? err.message : "Không lấy được trạng thái job."); }
    }, 2500);
    return () => window.clearInterval(timer);
  }, [job?.id, job?.status, job?.mediaKind]);
  useEffect(() => {
    if (!job) return;
    let active = true;
    const token = localStorage.getItem("accessToken") || "";
    fetch(audioFileUrl(job.id, job.mediaKind || "audio"), { headers: { Authorization: `Bearer ${token}` } }).then((response) => {
      if (!response.ok) throw new Error("Không tải được file để phát.");
      return response.blob();
    }).then((blob) => { if (active) setAudioUrl(URL.createObjectURL(blob)); }).catch(() => undefined);
    return () => { active = false; setAudioUrl((url) => { if (url) URL.revokeObjectURL(url); return ""; }); };
  }, [job?.id, job?.mediaKind]);

  async function selectFile(candidate?: File) {
    if (!candidate) return;
    setError(""); setNotice(""); setResult(null); setJob(null); setAudioUrl("");
    const ext = candidate.name.split(".").pop()?.toLowerCase();
    const video = candidate.type.startsWith("video/") || ["mp4", "mov", "mkv", "webm"].includes(ext || "");
    if (!ext || !(video ? ["mp4", "mov", "mkv", "webm"].includes(ext) : ["wav", "mp3", "m4a", "flac"].includes(ext))) { setError("Chỉ hỗ trợ audio WAV, MP3, M4A, FLAC và video MP4, MOV, MKV, WebM."); return; }
    if (candidate.size > MAX_SIZE) { setError("Dung lượng file tối đa là 50 MB."); return; }
    if (!candidate.size) { setError("File âm thanh đang trống."); return; }
    // Upload the original file bytes; BE2 reads duration and extracts audio.
    setFile(candidate);
  }

  async function submit() {
    if (!file || !targets.length) return;
    setBusy(true); setError(""); setUploadProgress(0);
    try {
      const created = await uploadAudioJob(file, source, targets, autoDetect, setUploadProgress);
      setJob(created); setNotice(created.status === "failed" ? created.errorMessage || "BE1 chưa nhận được job." : "Audio đã tải lên. Đang chờ kết quả xử lý.");
      if (created.status === "completed") setResult(await getAudioResult(created.id, created.mediaKind || "audio"));
    } catch (err) { setError(err instanceof Error ? err.message : "Tải file thất bại."); }
    finally { setBusy(false); }
  }

  const speakers = useMemo(() => [...new Set((result?.session.segments || []).map((segment) => segment.speakerLabel).filter((value): value is string => Boolean(value)))], [result]);
  const segments = useMemo(() => (result?.session.segments || []).filter((segment) => {
    const translated = segment.translations.find((item) => item.targetLanguageCode === languageFilter)?.translatedText || "";
    return `${segment.text} ${translated}`.toLowerCase().includes(search.toLowerCase()) && (!speakerFilter || segment.speakerLabel === speakerFilter);
  }), [result, languageFilter, search, speakerFilter]);
  useEffect(() => {
    if (preferences.autoScroll && result) resultEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [segments.length, preferences.autoScroll, result]);
  const vocabularySource = result?.session.sourceLanguage?.code || job?.sourceLanguageCode || languages[0]?.code || "";
  const vocabularyTargetCode = job?.targetLanguageCodes?.find((code) => code !== vocabularySource) || languages.find((language) => language.code !== vocabularySource)?.code || "";
  function exportTranscript(format: "txt" | "srt" | "vtt") {
    if (!result) return;
    const lines = segments.map((segment, index) => {
      const text = segment.translations.find((translation) => translation.targetLanguageCode === languageFilter)?.translatedText || segment.text;
      if (format === "txt") return `[${stamp(segment.startMs)}] ${text}`;
      const start = segment.startMs || 0; const end = segment.endMs ?? start + 1500;
      const timestamp = (value: number, separator: string) => `${String(Math.floor(value / 3600000)).padStart(2, "0")}:${String(Math.floor(value / 60000) % 60).padStart(2, "0")}:${String(Math.floor(value / 1000) % 60).padStart(2, "0")}${separator}${String(value % 1000).padStart(3, "0")}`;
      return format === "srt" ? `${index + 1}\n${timestamp(start, ",")} --> ${timestamp(end, ",")}\n${text}` : `${timestamp(start, ".")} --> ${timestamp(end, ".")}\n${text}`;
    });
    const body = format === "txt" ? lines.join("\n") : `${format === "vtt" ? "WEBVTT\n\n" : ""}${lines.join("\n\n")}`;
    saveText(body, `transcript-${languageFilter || "original"}.${format}`, format === "vtt" ? "text/vtt" : "text/plain");
  }

  function exportPdf() {
    if (!result) return;
    const printable = segments.map((segment) => {
      const translated = segment.translations.find((item) => item.targetLanguageCode === languageFilter)?.translatedText;
      return `<article><small>${stamp(segment.startMs)}${segment.speakerLabel ? ` · ${escapeHtml(segment.speakerLabel)}` : ""}</small><p>${escapeHtml(languageFilter ? translated || segment.text : segment.text)}</p></article>`;
    }).join("");
    const popup = window.open("", "_blank", "width=800,height=900");
    if (!popup) { setError("Trình duyệt đang chặn cửa sổ in. Hãy cho phép popup rồi thử lại."); return; }
    popup.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(copy.printTitle)}</title><style>body{font:15px Arial,sans-serif;color:#172033;max-width:720px;margin:40px auto}h1{font-size:24px}article{padding:12px 0;border-bottom:1px solid #ddd}small{color:#5666aa}p{line-height:1.6}</style></head><body><h1>${escapeHtml(file?.name || job?.fileName || copy.printTitle)}</h1>${printable}</body></html>`);
    popup.document.close(); popup.focus(); popup.print();
  }

  return <div>
    <div className="mx-auto max-w-6xl pb-10">
      <header className="mb-7 flex flex-wrap items-end justify-between gap-4">
        <div><p className="text-sm font-semibold text-indigo-600">AbyssLive · Media Studio</p><h1 style={{ fontSize: `calc(${preferences.fontSize}px + 12px)` }} className="mt-2 font-bold tracking-tight text-slate-900">{copy.title}</h1><p className="mt-2 max-w-2xl text-sm text-slate-500">{copy.intro}</p></div>
        {job && <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm shadow-sm"><span className="text-slate-400">{copy.job} </span><span className="font-mono text-slate-700">{job.id.slice(0, 8)}</span><span className="ml-3 rounded-full bg-indigo-50 px-2.5 py-1 font-medium capitalize text-indigo-700">{job.status}</span></div>}
      </header>

      {!job && <div className="grid gap-5 lg:grid-cols-[1.3fr_.7fr]">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
          <div className="mb-4 flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-xl bg-indigo-50 text-indigo-600"><FileAudio size={20}/></span><div><h2 className="font-semibold text-slate-900">{copy.source}</h2><p className="text-xs text-slate-500">{copy.limits}</p></div></div>
          {!file ? <button type="button" onClick={() => inputRef.current?.click()} onDragOver={(event) => { event.preventDefault(); setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={(event) => { event.preventDefault(); setDragging(false); void selectFile(event.dataTransfer.files[0]); }} className={`flex min-h-64 w-full flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 text-center transition ${dragging ? "border-indigo-500 bg-indigo-50" : "border-slate-200 bg-slate-50 hover:border-indigo-300 hover:bg-indigo-50/40"}`}><span className="grid h-14 w-14 place-items-center rounded-2xl bg-white text-indigo-600 shadow-sm"><UploadCloud size={25}/></span><span className="mt-4 font-semibold text-slate-800">{copy.drop}</span><span className="mt-1 text-sm text-slate-500">{copy.or}</span><span className="mt-4 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white">{copy.choose}</span></button> : <div className="flex items-center gap-4 rounded-2xl border border-indigo-100 bg-indigo-50/60 p-4"><span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-white text-indigo-600"><AudioLines/></span><div className="min-w-0 flex-1"><p className="truncate font-semibold text-slate-800">{file.name}</p><p className="mt-1 text-xs text-slate-500">{(file.size / 1024 / 1024).toFixed(2)} MB</p></div><button type="button" aria-label={copy.removeFile} onClick={() => setFile(null)} className="rounded-lg p-2 text-slate-500 hover:bg-white hover:text-red-600"><X size={18}/></button></div>}
          <input ref={inputRef} type="file" accept={ACCEPT} className="hidden" onChange={(event) => { void selectFile(event.target.files?.[0]); event.currentTarget.value = ""; }}/>
        </section>
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7"><div className="mb-5"><h2 className="font-semibold text-slate-900">{copy.config}</h2><p className="mt-1 text-xs text-slate-500">{copy.configHint}</p></div>
          <label className="flex items-start gap-3 rounded-xl border border-slate-200 p-3"><input type="checkbox" checked={autoDetect} onChange={(event) => setAutoDetect(event.target.checked)} className="mt-1 accent-indigo-600"/><span><span className="block text-sm font-medium text-slate-800">{copy.auto}</span></span></label>
          <label className="mt-4 block text-xs font-semibold uppercase tracking-wide text-slate-500">{copy.sourceLang}</label><select disabled={autoDetect} value={source} onChange={(event) => setSource(event.target.value)} className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm text-slate-800 disabled:bg-slate-100">{languages.map((language) => <option key={language.code} value={language.code}>{localizedLanguageName(language.code, language.name, preferences.displayLanguage)} ({language.code})</option>)}</select>
          <label className="mt-5 block text-xs font-semibold uppercase tracking-wide text-slate-500">{copy.targetLang}</label><div className="mt-2 max-h-44 space-y-1 overflow-y-auto rounded-xl border border-slate-200 p-2">{languages.filter((language) => autoDetect || language.code !== source).map((language) => <label key={language.code} className="flex cursor-pointer items-center gap-3 rounded-lg px-2 py-2 hover:bg-slate-50"><input type="checkbox" checked={targets.includes(language.code)} onChange={() => setTargets((current) => current.includes(language.code) ? current.filter((code) => code !== language.code) : [...current, language.code])} className="accent-indigo-600"/><span className="flex-1 text-sm text-slate-700">{localizedLanguageName(language.code, language.name, preferences.displayLanguage)}</span><span className="text-xs text-slate-400">{language.code}</span></label>)}</div>
          <button disabled={!file || !targets.length || busy} onClick={() => void submit()} className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-80">{busy ? <><LoaderCircle className="animate-spin" size={17}/> {copy.uploading} {uploadProgress}%</> : <><Activity size={17}/> {copy.upload}</>}</button>
        </section>
      </div>}

      {busy && <div className="mt-4 h-2 overflow-hidden rounded-full bg-slate-200"><div className="h-full rounded-full bg-indigo-600 transition-all" style={{ width: `${uploadProgress}%` }}/></div>}
      {(error || notice) && <div role={error ? "alert" : "status"} className={`mt-5 rounded-xl border px-4 py-3 text-sm ${error ? "border-red-200 bg-red-50 text-red-700" : "border-indigo-100 bg-indigo-50 text-indigo-800"}`}>{error || notice}</div>}

      {job && <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-4"><div><p className="text-xs font-semibold uppercase tracking-wide text-indigo-600">{job.fileName || file?.name || "Audio job"}</p><h2 className="mt-1 text-xl font-semibold text-slate-900">{job.status === "completed" ? copy.completed : job.status === "failed" ? copy.failed : copy.processing}</h2></div><div className="flex gap-2">{job.status === "failed" && <button onClick={() => void retryAudioJob(job.id, job.mediaKind || "audio").then(setJob).catch((err) => setError(err.message))} className="rounded-lg border border-indigo-200 px-3 py-2 text-sm font-medium text-indigo-700">{copy.retry}</button>}{job.mediaKind !== "video" && ["queued", "processing"].includes(job.status) && <button onClick={() => void cancelAudioJob(job.id).then((cancelled) => { setJob(cancelled); setNotice(copy.cancelNotice); }).catch((err) => setError(err.message))} className="rounded-lg border border-red-200 px-3 py-2 text-sm font-medium text-red-700">{copy.cancel}</button>}<button onClick={() => { setJob(null); setResult(null); setFile(null); setNotice(""); }} className="rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600">{copy.newJob}</button></div></div>
        {job.status !== "completed" && <div className="mt-5"><div className="mb-2 flex justify-between text-xs text-slate-500"><span>{job.errorMessage || copy.waiting}</span><span>{job.progressPercent || (job.status === "processing" ? 10 : 0)}%</span></div><div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-indigo-600 transition-all" style={{ width: `${job.progressPercent || (job.status === "processing" ? 10 : 0)}%` }}/></div></div>}
        {job.status === "completed" && <>
          {audioUrl && (job.mediaKind === "video" ? <video ref={(element) => { mediaRef.current = element; }} controls playsInline src={audioUrl} className="mt-5 max-h-[420px] w-full rounded-xl bg-slate-950"/> : <audio ref={(element) => { mediaRef.current = element; }} controls src={audioUrl} className="mt-5 w-full"/>)}
          <div className="mt-5 grid gap-3 sm:grid-cols-2"><label className="relative"><Search className="absolute left-3 top-3 text-slate-400" size={16}/><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={copy.search} className="w-full rounded-xl border border-slate-200 py-2.5 pl-9 pr-3 text-sm outline-none focus:border-indigo-400"/></label><select value={languageFilter} onChange={(event) => setLanguageFilter(event.target.value)} className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm"><option value="">{copy.original}</option>{(job.targetLanguageCodes || []).map((code) => <option key={code} value={code}>{languages.find((language) => language.code === code)?.name || code}</option>)}</select></div>
          {speakers.length > 0 && <label className="mt-3 flex items-center gap-2 text-sm text-slate-600">{copy.speakerFilter} <select value={speakerFilter} onChange={(event) => setSpeakerFilter(event.target.value)} className="rounded-lg border border-slate-200 px-2 py-1"><option value="">{copy.allSpeakers}</option>{speakers.map((speaker) => <option key={speaker}>{speaker}</option>)}</select></label>}
          <div className="mt-4 flex flex-wrap gap-2"><button onClick={() => exportTranscript("txt")} className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600"><Download size={14}/> TXT</button><button onClick={() => exportTranscript("srt")} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600">SRT</button><button onClick={() => exportTranscript("vtt")} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600">VTT</button><button onClick={exportPdf} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600">PDF</button></div>
          <div className="mt-5 divide-y divide-slate-100 rounded-xl border border-slate-100">{!preferences.showSource && !preferences.showTranslated && <p className="p-4 text-sm text-slate-500">{copy.hidden}</p>}{segments.map((segment) => { const translation = segment.translations.find((item) => item.targetLanguageCode === languageFilter); const text = languageFilter ? translation?.translatedText || "" : segment.text; const shownLanguage = languageFilter || vocabularySource; const otherLanguage = shownLanguage === vocabularySource ? vocabularyTargetCode : vocabularySource; const openTerm = (term: string) => setVocabularyTarget({ term, context: segment.text, segmentId: segment.id, source: shownLanguage, target: otherLanguage }); return <article key={segment.id} className="grid gap-3 p-4 sm:grid-cols-[64px_1fr_auto]"><button onClick={() => { if (mediaRef.current && segment.startMs !== null) { mediaRef.current.currentTime = segment.startMs / 1000; void mediaRef.current.play(); } }} className="h-fit rounded-lg bg-indigo-50 px-2 py-1 text-xs font-semibold text-indigo-700">{stamp(segment.startMs)}<span className="ml-1 inline-block align-middle"><Play size={11}/></span></button><div>{((languageFilter && preferences.showTranslated) || (!languageFilter && preferences.showSource)) && <p style={{ fontSize: `${preferences.fontSize}px` }} className="leading-6 text-slate-900 dark:text-slate-100"><SegmentedText text={text || segment.text} languageCode={shownLanguage || "und"} onSelect={openTerm}/></p>}{languageFilter && translation && preferences.showSource && <p style={{ fontSize: `${preferences.fontSize}px` }} className="mt-1 leading-6 text-slate-700 dark:text-slate-300">{segment.text}</p>}{segment.speakerLabel && <p className="mt-2 text-xs font-medium text-indigo-600">{segment.speakerLabel}</p>}</div><button title={copy.addVocabulary} onClick={() => openTerm(text || segment.text)} className="h-fit rounded-lg p-2 text-indigo-600 hover:bg-indigo-50"><BookPlus size={15}/></button></article>; })}{segments.length === 0 && <p className="p-8 text-center text-sm text-slate-500">{search || speakerFilter ? copy.noMatch : copy.emptyResult}</p>}</div>
        </>}
      </section>}
      {vocabularyTarget && result && languages.length > 1 && <VocabularyAnalyzeDialog initialTerm={vocabularyTarget.term} context={vocabularyTarget.context} languages={languages} initialSource={vocabularyTarget.source} initialTarget={vocabularyTarget.target} sessionId={job?.sessionId || undefined} segmentId={vocabularyTarget.segmentId} onClose={() => setVocabularyTarget(null)}/>}
      <p className="mt-5 text-xs text-slate-400">{copy.footer}</p>
    </div>
  </div>;
}

export default function AudioTranslationPage() {
  return <DashboardLayout><AudioJobTranslationContent/></DashboardLayout>;
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character] || character);
}
