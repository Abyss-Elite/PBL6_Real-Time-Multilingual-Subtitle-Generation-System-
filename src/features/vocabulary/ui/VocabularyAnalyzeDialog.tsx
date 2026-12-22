"use client";

import { useState } from "react";
import Link from "next/link";
import { BookPlus, LoaderCircle, X } from "lucide-react";
import { analyzeVocabulary, type VocabularyEntry } from "@/features/vocabulary/api/vocabulary.api";

interface LanguageOption { code: string; name: string }
interface Props {
  initialTerm: string;
  context: string;
  languages: LanguageOption[];
  initialSource: string;
  initialTarget: string;
  sessionId?: string;
  segmentId?: string;
  onClose: () => void;
}

export function VocabularyAnalyzeDialog({ initialTerm, context, languages, initialSource, initialTarget, sessionId, segmentId, onClose }: Props) {
  const [term, setTerm] = useState(initialTerm);
  const [source, setSource] = useState(initialSource);
  const [target, setTarget] = useState(initialTarget);
  const [entry, setEntry] = useState<VocabularyEntry | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true); setError("");
    try {
      setEntry(await analyzeVocabulary({ term: term.trim(), context, sourceLanguageCode: source, targetLanguageCode: target, sessionId, segmentId }));
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Không thể phân tích từ vựng."); }
    finally { setBusy(false); }
  }

  return <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/55 p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section role="dialog" aria-modal="true" aria-labelledby="vocabulary-dialog-title" className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl sm:p-7">
      <div className="flex items-start justify-between gap-4"><div><p className="text-xs font-semibold uppercase tracking-wide text-indigo-600">Sổ tay từ vựng</p><h2 id="vocabulary-dialog-title" className="mt-1 text-xl font-bold text-slate-900">Phân tích từ hoặc cụm từ</h2></div><button type="button" onClick={onClose} aria-label="Đóng" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><X size={18}/></button></div>
      {!entry ? <form onSubmit={(event) => void submit(event)} className="mt-5 space-y-4">
        <label className="block text-sm font-medium text-slate-700">Từ/cụm từ<textarea required maxLength={255} rows={2} value={term} onChange={(event) => setTerm(event.target.value)} className="mt-1.5 w-full resize-y rounded-xl border border-slate-200 px-3 py-2.5 font-normal outline-none focus:border-indigo-400"/></label>
        <p className="rounded-xl bg-slate-50 px-3 py-2 text-xs leading-5 text-slate-500">Ngữ cảnh: {context || "Không có ngữ cảnh"}</p>
        <div className="grid gap-3 sm:grid-cols-2"><label className="text-sm font-medium text-slate-700">Ngôn ngữ gốc<select required value={source} onChange={(event) => setSource(event.target.value)} className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5">{languages.map((language) => <option key={language.code} value={language.code}>{language.name}</option>)}</select></label><label className="text-sm font-medium text-slate-700">Giải thích/dịch sang<select required value={target} onChange={(event) => setTarget(event.target.value)} className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5">{languages.filter((language) => language.code !== source).map((language) => <option key={language.code} value={language.code}>{language.name}</option>)}</select></label></div>
        {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        <button disabled={busy || !term.trim() || !source || !target} className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white disabled:opacity-50">{busy ? <><LoaderCircle size={17} className="animate-spin"/> Đang phân tích…</> : <><BookPlus size={17}/> Phân tích và lưu</>}</button>
      </form> : <div className="mt-5 space-y-4">
        <div className="rounded-2xl bg-indigo-50 p-4"><p className="text-xs font-medium uppercase tracking-wide text-indigo-500">{entry.sourceLanguageCode} → {entry.targetLanguageCode}{entry.partOfSpeech ? ` · ${entry.partOfSpeech}` : ""}</p><p className="mt-1 text-2xl font-bold text-slate-900">{entry.term}</p>{entry.pronunciation && <p className="mt-1 text-sm text-slate-500">{entry.pronunciation}</p>}<p className="mt-3 text-lg font-semibold text-indigo-800">{entry.translation}</p></div>
        <div><h3 className="text-sm font-semibold text-slate-800">Nghĩa trong ngữ cảnh</h3><p className="mt-1 text-sm leading-6 text-slate-600">{entry.definition}</p></div>
        {entry.exampleSentence && <div><h3 className="text-sm font-semibold text-slate-800">Ví dụ</h3><p className="mt-1 text-sm leading-6 text-slate-600">{entry.exampleSentence}</p></div>}
        {entry.collocations.length > 0 && <div><h3 className="text-sm font-semibold text-slate-800">Cụm từ thường đi cùng</h3><div className="mt-2 flex flex-wrap gap-2">{entry.collocations.map((item) => <span key={item} className="rounded-full bg-slate-100 px-3 py-1 text-xs text-slate-700">{item}</span>)}</div></div>}
        {entry.relatedWords.length > 0 && <p className="text-sm text-slate-500">Từ liên quan: {entry.relatedWords.join(" · ")}</p>}
        <div className="flex flex-wrap justify-between gap-3 border-t border-slate-100 pt-4"><Link href="/vocabulary" onClick={onClose} className="text-sm font-medium text-indigo-700 hover:underline">Mở sổ tay từ vựng</Link><button type="button" onClick={onClose} className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white">Xong</button></div>
      </div>}
    </section>
  </div>;
}
