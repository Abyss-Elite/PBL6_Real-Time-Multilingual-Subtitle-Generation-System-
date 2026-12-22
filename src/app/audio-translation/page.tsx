"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Activity, AudioLines, BookPlus, Clipboard, Download, FileAudio, LoaderCircle, Play, Search, UploadCloud, X } from "lucide-react";
import { DashboardLayout } from "@/widgets/dashboard/DashboardLayout";
import { getLanguages } from "@/entities/language/api/language.api";
import type { Language } from "@/entities/language/model/language.types";
import { audioFileUrl, cancelAudioJob, getAudioJob, getAudioResult, retryAudioJob, uploadAudioJob, type AudioJob, type AudioResult } from "@/features/audio-translation/api/audio-jobs.api";
import { VocabularyAnalyzeDialog } from "@/features/vocabulary/ui/VocabularyAnalyzeDialog";

const ACCEPT = ".wav,.mp3,.m4a,.flac,audio/wav,audio/mpeg,audio/mp4,audio/flac";
const MAX_SIZE = 50 * 1024 * 1024;
const MAX_DURATION = 2 * 60 * 60;

function stamp(ms: number | null) {
  if (ms === null) return "--:--";
  const seconds = Math.floor(ms / 1000);
  return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
}
function durationLabel(ms: number) {
  const totalSeconds = Math.floor(ms / 1000);
  return `${Math.floor(totalSeconds / 60)}:${String(totalSeconds % 60).padStart(2, "0")}`;
}
function saveText(text: string, filename: string, mime: string) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([text], { type: mime }));
  link.download = filename;
  link.click();
  URL.revokeObjectURL(link.href);
}

export default function AudioTranslationPage() {
  const inputRef = useRef<HTMLInputElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const [languages, setLanguages] = useState<Language[]>([]);
  const [file, setFile] = useState<File | null>(null);
  const [durationMs, setDurationMs] = useState(0);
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
  const [vocabularyTarget, setVocabularyTarget] = useState<{ term: string; context: string; segmentId: string } | null>(null);

  useEffect(() => { getLanguages().then((items) => { setLanguages(items); if (items.length) { setSource(items[0].code); setTargets(items.length > 1 ? [items[1].code] : []); } }).catch((err) => setError(err instanceof Error ? err.message : "Không tải được ngôn ngữ.")); }, []);
  useEffect(() => {
    if (!job || !["queued", "uploading", "processing"].includes(job.status)) return;
    const timer = window.setInterval(async () => {
      try {
        const next = await getAudioJob(job.id);
        setJob(next);
        if (next.status === "completed") setResult(await getAudioResult(job.id));
      } catch (err) { setError(err instanceof Error ? err.message : "Không lấy được trạng thái job."); }
    }, 2500);
    return () => window.clearInterval(timer);
  }, [job?.id, job?.status]);
  useEffect(() => {
    if (!job) return;
    let active = true;
    const token = localStorage.getItem("accessToken") || "";
    fetch(audioFileUrl(job.id), { headers: { Authorization: `Bearer ${token}` } }).then((response) => {
      if (!response.ok) throw new Error("Không tải được audio để phát.");
      return response.blob();
    }).then((blob) => { if (active) setAudioUrl(URL.createObjectURL(blob)); }).catch(() => undefined);
    return () => { active = false; setAudioUrl((url) => { if (url) URL.revokeObjectURL(url); return ""; }); };
  }, [job?.id]);

  async function selectFile(candidate?: File) {
    if (!candidate) return;
    setError(""); setNotice(""); setResult(null); setJob(null); setAudioUrl("");
    const ext = candidate.name.split(".").pop()?.toLowerCase();
    if (!ext || !["wav", "mp3", "m4a", "flac"].includes(ext)) { setError("Chỉ hỗ trợ WAV, MP3, M4A và FLAC."); return; }
    if (candidate.size > MAX_SIZE) { setError("Dung lượng file tối đa là 50 MB."); return; }
    if (!candidate.size) { setError("File âm thanh đang trống."); return; }
    const objectUrl = URL.createObjectURL(candidate);
    const probe = document.createElement("audio"); probe.preload = "metadata"; probe.src = objectUrl;
    probe.onloadedmetadata = () => {
      URL.revokeObjectURL(objectUrl);
      if (!Number.isFinite(probe.duration) || probe.duration <= 0) { setError("Không đọc được thời lượng hoặc định dạng audio không hợp lệ."); return; }
      if (probe.duration > MAX_DURATION) { setError("Thời lượng audio tối đa là 2 giờ."); return; }
      setFile(candidate); setDurationMs(Math.round(probe.duration * 1000));
    };
    probe.onerror = () => { URL.revokeObjectURL(objectUrl); setError("Trình duyệt không đọc được file này. Hãy thử WAV, MP3, M4A hoặc FLAC khác."); };
  }

  async function submit() {
    if (!file || !targets.length) return;
    setBusy(true); setError(""); setUploadProgress(0);
    try {
      const created = await uploadAudioJob(file, source, targets, autoDetect, durationMs, setUploadProgress);
      setJob(created); setNotice(created.status === "failed" ? created.errorMessage || "BE1 chưa nhận được job." : "Audio đã tải lên. Đang chờ kết quả xử lý.");
      if (created.status === "completed") setResult(await getAudioResult(created.id));
    } catch (err) { setError(err instanceof Error ? err.message : "Tải file thất bại."); }
    finally { setBusy(false); }
  }

  const speakers = useMemo(() => [...new Set((result?.session.segments || []).map((segment) => segment.speakerLabel).filter((value): value is string => Boolean(value)))], [result]);
  const segments = useMemo(() => (result?.session.segments || []).filter((segment) => {
    const translated = segment.translations.find((item) => item.targetLanguageCode === languageFilter)?.translatedText || "";
    return `${segment.text} ${translated}`.toLowerCase().includes(search.toLowerCase()) && (!speakerFilter || segment.speakerLabel === speakerFilter);
  }), [result, languageFilter, search, speakerFilter]);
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
    popup.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Transcript</title><style>body{font:15px Arial,sans-serif;color:#172033;max-width:720px;margin:40px auto}h1{font-size:24px}article{padding:12px 0;border-bottom:1px solid #ddd}small{color:#5666aa}p{line-height:1.6}</style></head><body><h1>${escapeHtml(file?.name || job?.fileName || "Transcript")}</h1>${printable}</body></html>`);
    popup.document.close(); popup.focus(); popup.print();
  }

  return <DashboardLayout>
    <div className="mx-auto max-w-6xl pb-10">
      <header className="mb-7 flex flex-wrap items-end justify-between gap-4">
        <div><p className="text-sm font-semibold text-indigo-600">AbyssLive · Media Studio</p><h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900">Dịch file âm thanh</h1><p className="mt-2 max-w-2xl text-sm text-slate-500">Tải audio lên, chọn ngôn ngữ và nhận transcript có mốc thời gian cùng bản dịch.</p></div>
        {job && <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm shadow-sm"><span className="text-slate-400">Job </span><span className="font-mono text-slate-700">{job.id.slice(0, 8)}</span><span className="ml-3 rounded-full bg-indigo-50 px-2.5 py-1 font-medium capitalize text-indigo-700">{job.status}</span></div>}
      </header>

      {!job && <div className="grid gap-5 lg:grid-cols-[1.3fr_.7fr]">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
          <div className="mb-4 flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-xl bg-indigo-50 text-indigo-600"><FileAudio size={20}/></span><div><h2 className="font-semibold text-slate-900">Tệp nguồn</h2><p className="text-xs text-slate-500">WAV · MP3 · M4A · FLAC, tối đa 50 MB / 2 giờ</p></div></div>
          {!file ? <button type="button" onClick={() => inputRef.current?.click()} onDragOver={(event) => { event.preventDefault(); setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={(event) => { event.preventDefault(); setDragging(false); void selectFile(event.dataTransfer.files[0]); }} className={`flex min-h-64 w-full flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 text-center transition ${dragging ? "border-indigo-500 bg-indigo-50" : "border-slate-200 bg-slate-50 hover:border-indigo-300 hover:bg-indigo-50/40"}`}><span className="grid h-14 w-14 place-items-center rounded-2xl bg-white text-indigo-600 shadow-sm"><UploadCloud size={25}/></span><span className="mt-4 font-semibold text-slate-800">Kéo thả audio vào đây</span><span className="mt-1 text-sm text-slate-500">hoặc chọn file từ máy tính</span><span className="mt-4 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white">Chọn file</span></button> : <div className="flex items-center gap-4 rounded-2xl border border-indigo-100 bg-indigo-50/60 p-4"><span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-white text-indigo-600"><AudioLines/></span><div className="min-w-0 flex-1"><p className="truncate font-semibold text-slate-800">{file.name}</p><p className="mt-1 text-xs text-slate-500">{(file.size / 1024 / 1024).toFixed(2)} MB · {durationLabel(durationMs)}</p></div><button type="button" aria-label="Xóa file đã chọn" onClick={() => { setFile(null); setDurationMs(0); }} className="rounded-lg p-2 text-slate-500 hover:bg-white hover:text-red-600"><X size={18}/></button></div>}
          <input ref={inputRef} type="file" accept={ACCEPT} className="hidden" onChange={(event) => { void selectFile(event.target.files?.[0]); event.currentTarget.value = ""; }}/>
        </section>
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7"><div className="mb-5"><h2 className="font-semibold text-slate-900">Cấu hình dịch</h2><p className="mt-1 text-xs text-slate-500">Chọn một hoặc nhiều ngôn ngữ đích.</p></div>
          <label className="flex items-start gap-3 rounded-xl border border-slate-200 p-3"><input type="checkbox" checked={autoDetect} onChange={(event) => setAutoDetect(event.target.checked)} className="mt-1 accent-indigo-600"/><span><span className="block text-sm font-medium text-slate-800">Tự nhận diện ngôn ngữ nguồn</span></span></label>
          <label className="mt-4 block text-xs font-semibold uppercase tracking-wide text-slate-500">Ngôn ngữ nguồn</label><select disabled={autoDetect} value={source} onChange={(event) => setSource(event.target.value)} className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm text-slate-800 disabled:bg-slate-100">{languages.map((language) => <option key={language.code} value={language.code}>{language.name} ({language.code})</option>)}</select>
          <label className="mt-5 block text-xs font-semibold uppercase tracking-wide text-slate-500">Ngôn ngữ đích</label><div className="mt-2 max-h-44 space-y-1 overflow-y-auto rounded-xl border border-slate-200 p-2">{languages.filter((language) => autoDetect || language.code !== source).map((language) => <label key={language.code} className="flex cursor-pointer items-center gap-3 rounded-lg px-2 py-2 hover:bg-slate-50"><input type="checkbox" checked={targets.includes(language.code)} onChange={() => setTargets((current) => current.includes(language.code) ? current.filter((code) => code !== language.code) : [...current, language.code])} className="accent-indigo-600"/><span className="flex-1 text-sm text-slate-700">{language.name}</span><span className="text-xs text-slate-400">{language.code}</span></label>)}</div>
          <button disabled={!file || !targets.length || busy} onClick={() => void submit()} className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50">{busy ? <><LoaderCircle className="animate-spin" size={17}/> Đang tải {uploadProgress}%</> : <><Activity size={17}/> Tải lên và dịch</>}</button>
        </section>
      </div>}

      {busy && <div className="mt-4 h-2 overflow-hidden rounded-full bg-slate-200"><div className="h-full rounded-full bg-indigo-600 transition-all" style={{ width: `${uploadProgress}%` }}/></div>}
      {(error || notice) && <div role={error ? "alert" : "status"} className={`mt-5 rounded-xl border px-4 py-3 text-sm ${error ? "border-red-200 bg-red-50 text-red-700" : "border-indigo-100 bg-indigo-50 text-indigo-800"}`}>{error || notice}</div>}

      {job && <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-4"><div><p className="text-xs font-semibold uppercase tracking-wide text-indigo-600">{job.fileName || file?.name || "Audio job"}</p><h2 className="mt-1 text-xl font-semibold text-slate-900">{job.status === "completed" ? "Kết quả dịch" : job.status === "failed" ? "Xử lý chưa thành công" : "Đang xử lý audio"}</h2></div><div className="flex gap-2">{job.status === "failed" && <button onClick={() => void retryAudioJob(job.id).then(setJob).catch((err) => setError(err.message))} className="rounded-lg border border-indigo-200 px-3 py-2 text-sm font-medium text-indigo-700">Thử lại</button>}{["queued", "processing"].includes(job.status) && <button onClick={() => void cancelAudioJob(job.id).then((cancelled) => { setJob(cancelled); setNotice("Đã hủy job."); }).catch((err) => setError(err.message))} className="rounded-lg border border-red-200 px-3 py-2 text-sm font-medium text-red-700">Hủy job</button>}<button onClick={() => { setJob(null); setResult(null); setFile(null); setNotice(""); }} className="rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600">Job mới</button></div></div>
        {job.status !== "completed" && <div className="mt-5"><div className="mb-2 flex justify-between text-xs text-slate-500"><span>{job.errorMessage || "Đang chờ BE1 xử lý và gửi transcript về."}</span><span>{job.progressPercent || (job.status === "processing" ? 10 : 0)}%</span></div><div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-indigo-600 transition-all" style={{ width: `${job.progressPercent || (job.status === "processing" ? 10 : 0)}%` }}/></div></div>}
        {job.status === "completed" && <>
          {audioUrl && <audio ref={audioRef} controls src={audioUrl} className="mt-5 w-full"/>}
          <div className="mt-5 grid gap-3 sm:grid-cols-2"><label className="relative"><Search className="absolute left-3 top-3 text-slate-400" size={16}/><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Tìm trong transcript và bản dịch" className="w-full rounded-xl border border-slate-200 py-2.5 pl-9 pr-3 text-sm outline-none focus:border-indigo-400"/></label><select value={languageFilter} onChange={(event) => setLanguageFilter(event.target.value)} className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm"><option value="">Transcript gốc</option>{(job.targetLanguageCodes || []).map((code) => <option key={code} value={code}>{languages.find((language) => language.code === code)?.name || code}</option>)}</select></div>
          {speakers.length > 0 && <label className="mt-3 flex items-center gap-2 text-sm text-slate-600">Lọc người nói <select value={speakerFilter} onChange={(event) => setSpeakerFilter(event.target.value)} className="rounded-lg border border-slate-200 px-2 py-1"><option value="">Tất cả</option>{speakers.map((speaker) => <option key={speaker}>{speaker}</option>)}</select></label>}
          <div className="mt-4 flex flex-wrap gap-2"><button onClick={() => exportTranscript("txt")} className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600"><Download size={14}/> TXT</button><button onClick={() => exportTranscript("srt")} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600">SRT</button><button onClick={() => exportTranscript("vtt")} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600">VTT</button><button onClick={exportPdf} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600">PDF</button></div>
          <div className="mt-5 divide-y divide-slate-100 rounded-xl border border-slate-100">{segments.map((segment) => { const translation = segment.translations.find((item) => item.targetLanguageCode === languageFilter); const text = languageFilter ? translation?.translatedText || "" : segment.text; return <article key={segment.id} className="grid gap-3 p-4 sm:grid-cols-[64px_1fr_auto_auto]"><button onClick={() => { if (audioRef.current && segment.startMs !== null) { audioRef.current.currentTime = segment.startMs / 1000; void audioRef.current.play(); } }} className="h-fit rounded-lg bg-indigo-50 px-2 py-1 text-xs font-semibold text-indigo-700">{stamp(segment.startMs)}<span className="ml-1 inline-block align-middle"><Play size={11}/></span></button><div><p className="text-sm leading-6 text-slate-800">{text || segment.text}</p>{languageFilter && translation && <p className="mt-1 text-xs text-slate-400">Gốc: {segment.text}</p>}{segment.speakerLabel && <p className="mt-2 text-xs font-medium text-indigo-600">{segment.speakerLabel}</p>}</div><button title="Thêm vào sổ tay từ vựng" onClick={() => { const selected = window.getSelection()?.toString().trim(); setVocabularyTarget({ term: selected || text || segment.text, context: segment.text, segmentId: segment.id }); }} className="h-fit rounded-lg p-2 text-indigo-600 hover:bg-indigo-50"><BookPlus size={15}/></button><button title="Sao chép" onClick={() => { void navigator.clipboard.writeText(text || segment.text).then(() => setNotice("Đã sao chép nội dung.")); }} className="h-fit rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"><Clipboard size={15}/></button></article>; })}{segments.length === 0 && <p className="p-8 text-center text-sm text-slate-500">{search || speakerFilter ? "Không tìm thấy segment phù hợp." : "BE1 chưa gửi segment nào về."}</p>}</div>
        </>}
      </section>}
      {vocabularyTarget && result && languages.length > 1 && <VocabularyAnalyzeDialog initialTerm={vocabularyTarget.term} context={vocabularyTarget.context} languages={languages} initialSource={vocabularySource} initialTarget={vocabularyTargetCode} sessionId={job?.sessionId || undefined} segmentId={vocabularyTarget.segmentId} onClose={() => setVocabularyTarget(null)}/>}
      <p className="mt-5 text-xs text-slate-400">File được lưu riêng theo tài khoản. Ngôn ngữ đích khả dụng phụ thuộc danh sách ngôn ngữ BE1 hỗ trợ.</p>
    </div>
  </DashboardLayout>;
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character] || character);
}
