"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, ArrowLeftRight, BookOpen, Check, ChevronLeft, ChevronRight, CircleHelp, Languages, LoaderCircle, RotateCcw, Search, Shuffle, Trash2, Volume2 } from "lucide-react";
import { DashboardLayout } from "@/widgets/dashboard/DashboardLayout";
import { deleteVocabulary, getVocabulary, updateVocabularyMastered, type VocabularyEntry } from "@/features/vocabulary/api/vocabulary.api";
import { useAppSettings } from "@/shared/settings/SettingsProvider";

type Filter = "all" | "learning" | "mastered";

function localizedLanguageName(code: string, label: string, locale: "vi" | "en" | "ja") {
  const names: Record<string, [string, string, string]> = {
    en: ["Tiếng Anh", "English", "英語"], ja: ["Tiếng Nhật", "Japanese", "日本語"], vi: ["Tiếng Việt", "Vietnamese", "ベトナム語"],
  };
  const index = locale === "vi" ? 0 : locale === "ja" ? 2 : 1;
  return names[code.toLowerCase()]?.[index] || label;
}

function shuffleIds(entries: VocabularyEntry[]) {
  const ids = entries.map((entry) => entry.id);
  for (let i = ids.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  return ids;
}

export default function VocabularyPage() {
  const { preferences } = useAppSettings();
  const copy = preferences.displayLanguage === "vi" ? { title: "Sổ tay từ vựng", intro: "Ôn lại từ/cụm từ đã lưu từ transcript của bạn.", practice: "Luyện tập flashcards", back: "Quay lại danh sách", shuffle: "Xem ngẫu nhiên", reset: "Thứ tự ban đầu", count: "từ", all: "Tất cả trạng thái", learning: "Chưa thuộc", mastered: "Đã thuộc", markLearning: "Đánh dấu chưa thuộc", markMastered: "Đánh dấu đã thuộc", search: "Tìm từ, bản dịch hoặc nghĩa", flip: "Đảo mặt thẻ", definition: "Định nghĩa:", translation: "Bản dịch:", example: "Ví dụ:", collocations: "Cụm từ thường đi cùng:", allLanguages: "Tất cả ngôn ngữ", noResults: "Không có từ vựng phù hợp", savedHint: "Lưu từ/cụm từ từ transcript hoặc đổi bộ lọc.", card: "Thẻ", tapFlip: "Nhấn thẻ để lật mặt", flipBack: "Lật lại", listLabel: "Danh sách từ vựng" } : preferences.displayLanguage === "ja" ? { title: "単語ノート", intro: "文字起こしから保存した単語やフレーズを復習します。", practice: "フラッシュカードで練習", back: "一覧に戻る", shuffle: "ランダム表示", reset: "元の順序", count: "語", all: "すべての状態", learning: "未習得", mastered: "習得済み", markLearning: "未習得にする", markMastered: "習得済みにする", search: "単語・翻訳・意味を検索", flip: "カードを反転", definition: "定義:", translation: "翻訳:", example: "例:", collocations: "よく使われる組み合わせ:", allLanguages: "すべての言語", noResults: "該当する単語がありません", savedHint: "文字起こしから保存するか、フィルターを変更してください。", card: "カード", tapFlip: "カードを押して裏返す", flipBack: "表に戻す", listLabel: "単語リスト" } : { title: "Vocabulary notebook", intro: "Review words and phrases saved from your transcripts.", practice: "Practice flashcards", back: "Back to list", shuffle: "Shuffle", reset: "Original order", count: "words", all: "All statuses", learning: "Not mastered", mastered: "Mastered", markLearning: "Mark as not mastered", markMastered: "Mark as mastered", search: "Search words, translations, or meanings", flip: "Reverse card", definition: "Definition:", translation: "Translation:", example: "Example:", collocations: "Common collocations:", allLanguages: "All languages", noResults: "No matching vocabulary", savedHint: "Save words or phrases from a transcript, or change the filters.", card: "Card", tapFlip: "Tap the card to flip it", flipBack: "Flip back", listLabel: "Vocabulary list" };
  const deleteCopy = preferences.displayLanguage === "vi"
    ? { title: "Xóa từ vựng?", message: "Bạn có chắc muốn xóa từ này khỏi sổ tay?", cancel: "Hủy", confirm: "Xóa từ", error: "Không xóa được từ vựng." }
    : preferences.displayLanguage === "ja"
      ? { title: "単語を削除しますか？", message: "この単語をノートから削除してもよろしいですか？", cancel: "キャンセル", confirm: "削除", error: "単語を削除できませんでした。" }
      : { title: "Delete vocabulary?", message: "Are you sure you want to remove this word from your notebook?", cancel: "Cancel", confirm: "Delete word", error: "Could not delete vocabulary." };
  const [entries, setEntries] = useState<VocabularyEntry[]>([]);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [language, setLanguage] = useState("all");
  const [randomOrder, setRandomOrder] = useState<string[] | null>(null);
  const [practice, setPractice] = useState(false);
  const [reverse, setReverse] = useState(false);
  const [cardIndex, setCardIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [busy, setBusy] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [pendingDelete, setPendingDelete] = useState<VocabularyEntry | null>(null);
  const [deleteError, setDeleteError] = useState("");

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      void getVocabulary(search).then((items) => { if (active) setEntries(items); })
        .catch((reason) => { if (active) setError(reason instanceof Error ? reason.message : "Không tải được sổ tay."); })
        .finally(() => { if (active) setLoading(false); });
    }, 180);
    return () => { active = false; window.clearTimeout(timer); };
  }, [search]);

  const languages = useMemo(() => [...new Map(entries.flatMap((entry) => [
    [entry.sourceLanguageCode, localizedLanguageName(entry.sourceLanguageCode, entry.sourceLanguage?.name || entry.sourceLanguageCode, preferences.displayLanguage)] as const,
    [entry.targetLanguageCode, localizedLanguageName(entry.targetLanguageCode, entry.targetLanguage?.name || entry.targetLanguageCode, preferences.displayLanguage)] as const,
  ])).entries()].filter(([code]) => ["vi", "en", "ja"].includes(code)), [entries, preferences.displayLanguage]);

  const cards = useMemo(() => {
    let filtered = entries.filter((entry) => {
      if (filter === "learning" && entry.isMastered) return false;
      if (filter === "mastered" && !entry.isMastered) return false;
      if (language !== "all" && entry.sourceLanguageCode !== language && entry.targetLanguageCode !== language) return false;
      return true;
    });
    if (randomOrder) {
      const order = new Map(randomOrder.map((id, index) => [id, index]));
      filtered = [...filtered].sort((a, b) => (order.get(a.id) ?? Number.MAX_SAFE_INTEGER) - (order.get(b.id) ?? Number.MAX_SAFE_INTEGER));
    }
    return filtered;
  }, [entries, filter, language, randomOrder]);

  useEffect(() => {
    if (cardIndex >= cards.length) setCardIndex(Math.max(0, cards.length - 1));
  }, [cardIndex, cards.length]);

  function randomize() {
    setRandomOrder(shuffleIds(cards));
    setCardIndex(0);
    setFlipped(false);
  }

  function togglePractice() {
    setPractice((current) => !current);
    setCardIndex(0);
    setFlipped(false);
  }

  function speak(entry: VocabularyEntry, useTranslation = false) {
    if (!("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(useTranslation ? entry.translation : entry.term);
    utterance.lang = useTranslation ? entry.targetLanguageCode : entry.sourceLanguageCode;
    window.speechSynthesis.speak(utterance);
  }

  async function mark(entry: VocabularyEntry, isMastered: boolean): Promise<boolean> {
    setBusy(entry.id); setError("");
    try {
      const updated = await updateVocabularyMastered(entry.id, isMastered);
      setEntries((current) => current.map((item) => item.id === entry.id ? updated : item));
      return true;
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Không cập nhật được trạng thái."); return false; }
    finally { setBusy(""); }
  }

  function remove(entry: VocabularyEntry) {
    setDeleteError("");
    setPendingDelete(entry);
  }

  async function confirmRemove() {
    if (!pendingDelete) return;
    const entry = pendingDelete;
    setBusy(entry.id);
    setError("");
    setDeleteError("");
    try {
      await deleteVocabulary(entry.id);
      setEntries((current) => current.filter((item) => item.id !== entry.id));
      setPendingDelete(null);
    } catch (reason) {
      setDeleteError(reason instanceof Error ? reason.message : deleteCopy.error);
    } finally {
      setBusy("");
    }
  }

  function closeDeleteDialog() {
    if (pendingDelete && busy === pendingDelete.id) return;
    setPendingDelete(null);
    setDeleteError("");
  }

  useEffect(() => {
    if (!pendingDelete || busy === pendingDelete.id) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setPendingDelete(null);
        setDeleteError("");
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [pendingDelete, busy]);

  function nextCard() { setCardIndex((index) => (index + 1) % Math.max(1, cards.length)); setFlipped(false); }
  function previousCard() { setCardIndex((index) => (index - 1 + cards.length) % Math.max(1, cards.length)); setFlipped(false); }

  const current = cards[cardIndex];
  const frontText = current ? (reverse ? current.translation : current.term) : "";
  const frontLanguage = current ? (reverse ? current.targetLanguageCode : current.sourceLanguageCode) : "";

  return <DashboardLayout><div style={{ fontSize: `${preferences.fontSize}px` }} className="mx-auto max-w-5xl pb-12 text-slate-900 dark:text-slate-100">
    <header className="mb-6"><p className="text-sm font-semibold text-indigo-600 dark:text-indigo-300">AbyssLive · {preferences.displayLanguage === "vi" ? "Học tập" : preferences.displayLanguage === "ja" ? "学習" : "Learning"}</p><h1 style={{ fontSize: `calc(${preferences.fontSize}px + 12px)` }} className="mt-1 font-bold text-slate-900 dark:text-white">{copy.title}</h1><p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{copy.intro}</p></header>

    <button onClick={togglePractice} disabled={!cards.length} className="flex w-full items-center justify-center gap-2 rounded-xl border border-indigo-300 bg-indigo-50 px-4 py-3 font-semibold text-indigo-950 hover:bg-indigo-100 disabled:opacity-80 dark:border-indigo-800 dark:bg-indigo-950/50 dark:text-indigo-100 dark:hover:bg-indigo-950">{practice ? <><ArrowLeft size={17}/> {copy.back}</> : <><BookOpen size={17}/> {copy.practice}</>}</button>

    <div className="mt-5 flex flex-wrap items-center justify-between gap-3"><button onClick={randomize} disabled={cards.length < 2} className="inline-flex items-center gap-2 rounded-lg px-1 py-2 text-indigo-700 hover:text-indigo-900 disabled:opacity-40 dark:text-indigo-300 dark:hover:text-indigo-200"><Shuffle size={17}/> {copy.shuffle}</button><button onClick={() => { setRandomOrder(null); setCardIndex(0); }} disabled={!randomOrder} className="inline-flex items-center gap-2 rounded-lg px-1 py-2 text-sm text-slate-500 hover:text-slate-800 disabled:opacity-40 dark:text-slate-400 dark:hover:text-slate-100"><RotateCcw size={15}/> {copy.reset}</button></div>

    {!practice && <div className="mb-5 grid gap-3 sm:grid-cols-[minmax(200px,1fr)_auto_auto]">
      <label className="relative"><Search size={16} className="absolute left-3 top-3 text-slate-400"/><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={copy.search} className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:border-indigo-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500"/></label>
      <select value={filter} onChange={(event) => setFilter(event.target.value as Filter)} className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"><option value="all">{copy.all}</option><option value="learning">{copy.learning}</option><option value="mastered">{copy.mastered}</option></select>
      <select value={language} onChange={(event) => setLanguage(event.target.value)} className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"><option value="all">{copy.allLanguages}</option>{languages.map(([code, name]) => <option key={code} value={code}>{name}</option>)}</select>
    </div>}

    {error && <p role="alert" className="mb-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700 dark:bg-red-950/50 dark:text-red-200">{error}</p>}
    <p className="mb-3 text-sm text-slate-600 dark:text-slate-300">{copy.title}: <strong className="text-slate-900 dark:text-white">{cards.length}</strong> {copy.count}</p>

    {loading ? <div className="flex justify-center py-12"><LoaderCircle className="animate-spin text-indigo-600"/></div> : !cards.length ? <div className="rounded-2xl border border-dashed border-slate-300 bg-white py-16 text-center dark:border-slate-700 dark:bg-slate-900"><Languages className="mx-auto text-slate-400"/><p className="mt-3 font-medium text-slate-700 dark:text-slate-200">{copy.noResults}</p><p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{copy.savedHint}</p></div> : practice && current ? <section className="mx-auto max-w-3xl">
      <div className="mb-3 flex items-center justify-between text-sm text-slate-500 dark:text-slate-400"><span>{copy.card} {cardIndex + 1} / {cards.length}</span><button onClick={() => setReverse((value) => !value)} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"><ArrowLeftRight size={16}/> {copy.flip}</button></div>
      <section style={{ fontSize: `${preferences.fontSize}px` }} className="min-h-[340px] rounded-2xl border border-slate-200 bg-white p-8 text-left shadow-sm dark:border-slate-700 dark:bg-slate-900 sm:p-12">
        {!flipped ? <button type="button" onClick={() => setFlipped(true)} className="flex min-h-[275px] w-full flex-col items-center justify-center text-center"><span className="mb-4 text-xs font-semibold uppercase tracking-widest text-indigo-500">{localizedLanguageName(frontLanguage, frontLanguage, preferences.displayLanguage)}</span><span className="text-4xl font-bold text-slate-900 dark:text-white sm:text-5xl">{frontText}</span><span className="mt-8 text-sm text-slate-500 dark:text-slate-400">{copy.tapFlip}</span></button> : <div className="min-h-[275px]"><div className="flex flex-wrap items-center gap-2"><h2 className="text-3xl font-bold text-slate-900 dark:text-white">{current.term}</h2>{current.partOfSpeech && <span className="text-sm italic text-slate-500 dark:text-slate-400">{current.partOfSpeech}</span>}<button type="button" onClick={() => speak(current)} aria-label={preferences.displayLanguage === "vi" ? "Nghe phát âm" : preferences.displayLanguage === "ja" ? "発音を聞く" : "Hear pronunciation"} className="rounded-full bg-indigo-50 p-2 text-indigo-700 hover:bg-indigo-100"><Volume2 size={18}/></button></div>{current.pronunciation && <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{current.pronunciation}</p>}<p className="mt-5 text-xl font-semibold text-indigo-700 dark:text-indigo-300">{current.translation}</p><p className="mt-3 leading-7 text-slate-700 dark:text-slate-200">{current.definition}</p>{current.exampleSentence && <p className="mt-4 border-l-2 border-indigo-200 pl-4 text-sm italic leading-6 text-slate-600 dark:text-slate-300">{current.exampleSentence}</p>}{current.collocations.length > 0 && <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">{copy.collocations} {current.collocations.join(" · ")}</p>}<button type="button" onClick={() => setFlipped(false)} className="mt-5 inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"><RotateCcw size={15}/> {copy.flipBack}</button></div>}
      </section>
      <div className="mt-4 flex items-center justify-between gap-2"><button onClick={previousCard} className="rounded-xl border border-slate-200 bg-white p-3 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800" aria-label={preferences.displayLanguage === "vi" ? "Thẻ trước" : preferences.displayLanguage === "ja" ? "前のカード" : "Previous card"}><ChevronLeft/></button><button disabled={busy === current.id} onClick={() => void mark(current, false).then((success) => { if (success) nextCard(); })} className="flex-1 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900 disabled:opacity-50 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200"><CircleHelp className="mr-2 inline" size={17}/> {copy.learning}</button><button disabled={busy === current.id} onClick={() => void mark(current, true).then((success) => { if (success) nextCard(); })} className="flex-1 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white disabled:opacity-50"><Check className="mr-2 inline" size={17}/> {copy.mastered}</button><button onClick={nextCard} className="rounded-xl border border-slate-200 bg-white p-3 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800" aria-label={preferences.displayLanguage === "vi" ? "Thẻ tiếp" : preferences.displayLanguage === "ja" ? "次のカード" : "Next card"}><ChevronRight/></button></div>
    </section> : <div className="space-y-4">{cards.map((entry) => <article key={entry.id} style={{ fontSize: `${preferences.fontSize}px` }} className={`rounded-2xl border bg-white p-5 shadow-sm dark:bg-slate-900 sm:p-6 ${entry.isMastered ? "border-emerald-200 dark:border-emerald-900" : "border-slate-200 dark:border-slate-700"}`}><div className="grid gap-5 sm:grid-cols-[1fr_auto]"><div><div className="flex flex-wrap items-center gap-2"><h2 className="text-2xl font-bold text-slate-900 dark:text-white">{entry.term}</h2>{entry.partOfSpeech && <span className="text-sm italic text-slate-500 dark:text-slate-400">({entry.partOfSpeech})</span>}<span className="text-sm text-slate-500 dark:text-slate-400">{entry.pronunciation}</span><button type="button" onClick={() => speak(entry)} aria-label={`Nghe ${entry.term}`} className="rounded-full bg-indigo-50 p-2 text-indigo-700 hover:bg-indigo-100"><Volume2 size={17}/></button></div><p className="mt-4 text-sm font-semibold text-slate-700 dark:text-slate-200">{copy.definition}</p><p className="mt-1 text-base leading-7 text-slate-800 dark:text-slate-200">{entry.definition}</p><p className="mt-4 text-sm font-semibold text-slate-700 dark:text-slate-200">{copy.translation}</p><p className="mt-1 text-base font-medium text-indigo-700 dark:text-indigo-300">{entry.translation}</p>{entry.exampleSentence && <><p className="mt-4 text-sm font-semibold text-slate-700 dark:text-slate-200">{copy.example}</p><p className="mt-1 border-l-2 border-indigo-200 pl-3 text-sm italic leading-6 text-slate-600 dark:text-slate-300">{entry.exampleSentence}</p></>}{entry.collocations.length > 0 && <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">{copy.collocations} {entry.collocations.join(" · ")}</p>}</div><div className="flex items-start gap-2 sm:flex-col sm:items-end"><span className={`rounded-full px-3 py-1 text-xs font-semibold ${entry.isMastered ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-200" : "bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-200"}`}>{entry.isMastered ? copy.mastered : copy.learning}</span><div className="flex gap-2 sm:mt-auto"><button disabled={busy === entry.id} onClick={() => void mark(entry, !entry.isMastered)} className={`rounded-lg px-3 py-2 text-xs font-semibold disabled:opacity-50 ${entry.isMastered ? "border border-amber-200 text-amber-800 hover:bg-amber-50 dark:border-amber-800 dark:text-amber-200 dark:hover:bg-amber-950/50" : "bg-emerald-600 text-white hover:bg-emerald-700"}`}>{entry.isMastered ? copy.markLearning : copy.markMastered}</button><button disabled={busy === entry.id} onClick={() => void remove(entry)} aria-label={`Xóa ${entry.term}`} className="rounded-lg border border-slate-200 p-2 text-slate-500 hover:border-red-200 hover:bg-red-50 hover:text-red-600 disabled:opacity-50 dark:border-slate-700 dark:text-slate-400"><Trash2 size={16}/></button></div></div></div></article>)}</div>}
  </div>
    {pendingDelete && <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && busy !== pendingDelete.id) {
          closeDeleteDialog();
        }
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="delete-vocabulary-title"
        className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-700 dark:bg-slate-900"
      >
        <div className="flex items-start gap-4">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-red-50 text-red-600 dark:bg-red-950/60 dark:text-red-300">
            <Trash2 size={20} />
          </span>
          <div className="min-w-0">
            <h2 id="delete-vocabulary-title" className="text-lg font-semibold text-slate-900 dark:text-white">
              {deleteCopy.title}
            </h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
              {deleteCopy.message}
            </p>
            <p className="mt-2 break-words rounded-lg bg-slate-50 px-3 py-2 font-semibold text-slate-900 dark:bg-slate-800 dark:text-white">
              {pendingDelete.term}
            </p>
            {deleteError && <p role="alert" className="mt-3 text-sm text-red-600 dark:text-red-300">{deleteError}</p>}
          </div>
        </div>
        <div className="mt-6 flex justify-end gap-3">
          <button
            type="button"
            autoFocus
            disabled={busy === pendingDelete.id}
            onClick={closeDeleteDialog}
            className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            {deleteCopy.cancel}
          </button>
          <button
            type="button"
            disabled={busy === pendingDelete.id}
            onClick={() => void confirmRemove()}
            className="inline-flex min-w-28 items-center justify-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {busy === pendingDelete.id && <LoaderCircle size={16} className="animate-spin" />}
            {deleteCopy.confirm}
          </button>
        </div>
      </section>
    </div>}
  </DashboardLayout>;
}
