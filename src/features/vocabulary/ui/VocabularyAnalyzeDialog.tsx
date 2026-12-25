"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { BookPlus, LoaderCircle, X } from "lucide-react";
import { analyzeVocabulary, saveVocabularyEntry, type VocabularyAnalysis, type VocabularyEntry, type VocabularyContext } from "@/features/vocabulary/api/vocabulary.api";
import { useAppSettings } from "@/shared/settings/SettingsProvider";

interface LanguageOption { code: string; name: string }
function localizedLanguageName(language: LanguageOption, locale: "vi" | "en" | "ja") {
  const names: Record<string, [string, string, string]> = {
    en: ["Tiếng Anh", "English", "英語"], ja: ["Tiếng Nhật", "Japanese", "日本語"], vi: ["Tiếng Việt", "Vietnamese", "ベトナム語"],
  };
  return names[language.code.toLowerCase()]?.[locale === "vi" ? 0 : locale === "ja" ? 2 : 1] || language.name;
}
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
  const { preferences } = useAppSettings();
  const copy = preferences.displayLanguage === "vi" ? { notebook: "Sổ tay từ vựng", title: "Phân tích từ hoặc cụm từ", term: "Từ/cụm từ", context: "Ngữ cảnh", noContext: "Không có ngữ cảnh", source: "Ngôn ngữ gốc", target: "Giải thích/dịch sang", analyze: "Xem cách dịch và sử dụng", analyzing: "Đang phân tích…", meaning: "Nghĩa trong ngữ cảnh", example: "Ví dụ", collocations: "Cụm từ thường đi cùng", related: "Từ liên quan", saved: "Đã lưu · Mở sổ tay từ vựng", add: "Thêm vào sổ tay", close: "Đóng", analyzeError: "Không thể phân tích từ vựng.", saveError: "Không thể lưu từ vựng." } : preferences.displayLanguage === "ja" ? { notebook: "単語ノート", title: "単語・フレーズを分析", term: "単語・フレーズ", context: "文脈", noContext: "文脈がありません", source: "元の言語", target: "翻訳先", analyze: "翻訳と使い方を見る", analyzing: "分析中…", meaning: "文脈での意味", example: "例", collocations: "よく使われる組み合わせ", related: "関連語", saved: "保存済み · 単語ノートを開く", add: "単語ノートに追加", close: "閉じる", analyzeError: "単語を分析できませんでした。", saveError: "単語を保存できませんでした。" } : { notebook: "Vocabulary notebook", title: "Analyze word or phrase", term: "Word or phrase", context: "Context", noContext: "No context", source: "Source language", target: "Translate or explain in", analyze: "See translation and usage", analyzing: "Analyzing…", meaning: "Meaning in context", example: "Example", collocations: "Common collocations", related: "Related words", saved: "Saved · Open vocabulary notebook", add: "Add to notebook", close: "Close", analyzeError: "Could not analyze vocabulary.", saveError: "Could not save vocabulary." };
  const [term, setTerm] = useState(initialTerm);
  const validSource = languages.some((language) => language.code === initialSource)
    ? initialSource
    : languages[0]?.code || "";
  const validTarget = languages.some((language) => language.code === initialTarget && language.code !== validSource)
    ? initialTarget
    : languages.find((language) => language.code !== validSource)?.code || "";
  const [source, setSource] = useState(validSource);
  const [target, setTarget] = useState(validTarget);
  const [entry, setEntry] = useState<VocabularyEntry | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const [analysis, setAnalysis] = useState<VocabularyAnalysis | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!initialTerm.trim() || !source || !target || source === target) return;
    let active = true;
    setBusy(true);
    analyzeVocabulary({ term: initialTerm.trim(), context, sourceLanguageCode: source, targetLanguageCode: target, sessionId, segmentId })
      .then((value) => { if (active) setAnalysis(value); })
      .catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : copy.analyzeError); })
      .finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, [context, source, target, initialTerm, segmentId, sessionId]);

  function contextInput(): VocabularyContext {
    return { term: term.trim(), context, sourceLanguageCode: source, targetLanguageCode: target, sessionId, segmentId };
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true); setError("");
    try {
      setAnalysis(await analyzeVocabulary(contextInput()));
      setSaved(false);
    } catch (reason) { setError(reason instanceof Error ? reason.message : copy.analyzeError); }
    finally { setBusy(false); }
  }

  async function save() {
    if (!analysis) return;
    setBusy(true); setError("");
    try { setEntry(await saveVocabularyEntry({ ...contextInput(), analysis })); setSaved(true); }
    catch (reason) { setError(reason instanceof Error ? reason.message : copy.saveError); }
    finally { setBusy(false); }
  }

  return <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/55 p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section role="dialog" aria-modal="true" aria-labelledby="vocabulary-dialog-title" style={{ fontSize: `${preferences.fontSize}px` }} className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 text-slate-900 shadow-2xl dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 sm:p-7">
      <div className="flex items-start justify-between gap-4"><div><p className="text-xs font-semibold uppercase tracking-wide text-indigo-600 dark:text-indigo-300">{copy.notebook}</p><h2 id="vocabulary-dialog-title" className="mt-1 text-xl font-bold text-slate-900 dark:text-white">{copy.title}</h2></div><button type="button" onClick={onClose} aria-label={copy.close} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"><X size={18}/></button></div>
      {!analysis ? <form onSubmit={(event) => void submit(event)} className="mt-5 space-y-4">
        <label className="block text-sm font-medium text-slate-700 dark:text-slate-200">{copy.term}<textarea required maxLength={255} rows={2} value={term} onChange={(event) => setTerm(event.target.value)} className="mt-1.5 w-full resize-y rounded-xl border border-slate-200 bg-white px-3 py-2.5 font-normal text-slate-900 outline-none focus:border-indigo-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"/></label>
        <p className="rounded-xl bg-slate-50 px-3 py-2 text-xs leading-5 text-slate-600 dark:bg-slate-800 dark:text-slate-300">{copy.context}: {context || copy.noContext}</p>
        <div className="grid gap-3 sm:grid-cols-2"><label className="text-sm font-medium text-slate-700 dark:text-slate-200">{copy.source}<select required value={source} onChange={(event) => setSource(event.target.value)} className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100">{languages.map((language) => <option key={language.code} value={language.code}>{localizedLanguageName(language, preferences.displayLanguage)}</option>)}</select></label><label className="text-sm font-medium text-slate-700 dark:text-slate-200">{copy.target}<select required value={target} onChange={(event) => setTarget(event.target.value)} className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100">{languages.filter((language) => language.code !== source).map((language) => <option key={language.code} value={language.code}>{localizedLanguageName(language, preferences.displayLanguage)}</option>)}</select></label></div>
        {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        <button disabled={busy || !term.trim() || !source || !target} className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white disabled:opacity-50">{busy ? <><LoaderCircle size={17} className="animate-spin"/> {copy.analyzing}</> : copy.analyze}</button>
      </form> : <div className="mt-5 space-y-4">
        <div className="rounded-2xl border border-indigo-100 bg-indigo-50 p-4 dark:border-indigo-900 dark:bg-indigo-950/50"><p className="text-xs font-medium uppercase tracking-wide text-indigo-600 dark:text-indigo-300">{source} → {target}{analysis.partOfSpeech ? ` · ${analysis.partOfSpeech}` : ""}</p><p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">{term}</p>{analysis.pronunciation && <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{analysis.pronunciation}</p>}<p className="mt-3 text-lg font-semibold text-indigo-800 dark:text-indigo-200">{analysis.translation}</p></div>
        <div><h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">{copy.meaning}</h3><p className="mt-1 text-sm leading-6 text-slate-600 dark:text-slate-300">{analysis.definition}</p></div>
        {analysis.exampleSentence && <div><h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">{copy.example}</h3><p className="mt-1 text-sm leading-6 text-slate-600 dark:text-slate-300">{analysis.exampleSentence}</p></div>}
        {analysis.collocations.length > 0 && <div><h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">{copy.collocations}</h3><div className="mt-2 flex flex-wrap gap-2">{analysis.collocations.map((item) => <span key={item} className="rounded-full bg-slate-100 px-3 py-1 text-xs text-slate-700 dark:bg-slate-800 dark:text-slate-200">{item}</span>)}</div></div>}
        {analysis.relatedWords.length > 0 && <p className="text-sm text-slate-600 dark:text-slate-300">{copy.related}: {analysis.relatedWords.join(" · ")}</p>}
        {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        <div className="flex flex-wrap justify-between gap-3 border-t border-slate-200 pt-4 dark:border-slate-700">{saved && entry ? <Link href="/vocabulary" onClick={onClose} className="text-sm font-medium text-indigo-700 hover:underline dark:text-indigo-300">{copy.saved}</Link> : <button type="button" disabled={busy} onClick={() => void save()} className="flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50">{busy ? <LoaderCircle size={15} className="animate-spin"/> : <BookPlus size={15}/>} {copy.add}</button>}<button type="button" onClick={onClose} className="rounded-lg bg-slate-800 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700 dark:bg-slate-700 dark:hover:bg-slate-600">{copy.close}</button></div>
      </div>}
    </section>
  </div>;
}
