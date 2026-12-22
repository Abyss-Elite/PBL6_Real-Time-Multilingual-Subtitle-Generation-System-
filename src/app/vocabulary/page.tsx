"use client";

import { useEffect, useState } from "react";
import { BookOpen, Search, Trash2 } from "lucide-react";
import { DashboardLayout } from "@/widgets/dashboard/DashboardLayout";
import { deleteVocabulary, getVocabulary, updateVocabularyNotes, type VocabularyEntry } from "@/features/vocabulary/api/vocabulary.api";

export default function VocabularyPage() {
  const [entries, setEntries] = useState<VocabularyEntry[]>([]);
  const [search, setSearch] = useState("");
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => { void getVocabulary(search).then((items) => { if (active) { setEntries(items); setNotes(Object.fromEntries(items.map((item) => [item.id, item.notes || ""]))); } }).catch((reason) => { if (active) setError(reason instanceof Error ? reason.message : "Không tải được sổ tay."); }); }, 200);
    return () => { active = false; window.clearTimeout(timer); };
  }, [search]);

  async function saveNotes(entry: VocabularyEntry) {
    setBusy(entry.id); setError("");
    try { const updated = await updateVocabularyNotes(entry.id, notes[entry.id]?.trim() || null); setEntries((current) => current.map((item) => item.id === entry.id ? updated : item)); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Không lưu được ghi chú."); }
    finally { setBusy(""); }
  }

  async function remove(entry: VocabularyEntry) {
    if (!window.confirm(`Xóa “${entry.term}” khỏi sổ tay?`)) return;
    setBusy(entry.id); setError("");
    try { await deleteVocabulary(entry.id); setEntries((current) => current.filter((item) => item.id !== entry.id)); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Không xóa được từ vựng."); }
    finally { setBusy(""); }
  }

  return <DashboardLayout><div className="mx-auto max-w-5xl pb-10">
    <header className="mb-6"><p className="text-sm font-semibold text-indigo-600">AbyssLive · Learning</p><h1 className="mt-1 text-3xl font-bold text-slate-900">Sổ tay từ vựng</h1><p className="mt-2 text-sm text-slate-500">Từ và cụm từ đã phân tích từ transcript của bạn.</p></header>
    <label className="relative mb-5 block"><Search size={17} className="absolute left-3 top-3 text-slate-400"/><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Tìm từ, bản dịch hoặc giải thích" className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-3 text-sm outline-none focus:border-indigo-400"/></label>
    {error && <p role="alert" className="mb-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
    {entries.length === 0 ? <div className="rounded-2xl border border-dashed border-slate-300 bg-white py-16 text-center"><BookOpen className="mx-auto text-slate-400"/><p className="mt-3 font-medium text-slate-700">Sổ tay đang trống</p><p className="mt-1 text-sm text-slate-500">Chọn một từ hoặc cụm từ trong transcript để phân tích và lưu.</p></div> : <div className="space-y-4">{entries.map((entry) => <article key={entry.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className="flex items-start justify-between gap-4"><div><div className="flex flex-wrap items-baseline gap-2"><h2 className="text-xl font-bold text-slate-900">{entry.term}</h2><span className="text-xs text-slate-400">{entry.sourceLanguage?.name || entry.sourceLanguageCode} → {entry.targetLanguage?.name || entry.targetLanguageCode}</span>{entry.partOfSpeech && <span className="text-xs italic text-slate-400">{entry.partOfSpeech}</span>}</div>{entry.pronunciation && <p className="mt-1 text-xs text-slate-400">{entry.pronunciation}</p>}<p className="mt-2 font-semibold text-indigo-700">{entry.translation}</p><p className="mt-2 text-sm leading-6 text-slate-600">{entry.definition}</p>{entry.exampleSentence && <p className="mt-3 border-l-2 border-indigo-200 pl-3 text-sm italic text-slate-500">{entry.exampleSentence}</p>}{entry.collocations.length > 0 && <p className="mt-3 text-xs text-slate-500">Cụm liên quan: {entry.collocations.join(" · ")}</p>}</div><button disabled={busy === entry.id} onClick={() => void remove(entry)} aria-label={`Xóa ${entry.term}`} className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-50"><Trash2 size={17}/></button></div><div className="mt-4 flex flex-col gap-2 sm:flex-row"><input value={notes[entry.id] || ""} maxLength={4000} onChange={(event) => setNotes((current) => ({ ...current, [entry.id]: event.target.value }))} placeholder="Ghi chú cá nhân…" className="min-w-0 flex-1 rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-400"/><button disabled={busy === entry.id} onClick={() => void saveNotes(entry)} className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50">{busy === entry.id ? "Đang lưu…" : "Lưu ghi chú"}</button></div></article>)}</div>}
  </div></DashboardLayout>;
}
