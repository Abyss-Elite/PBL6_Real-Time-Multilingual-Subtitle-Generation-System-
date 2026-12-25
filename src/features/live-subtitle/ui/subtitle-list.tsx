import { useEffect, useRef } from "react";
import { BookPlus } from "lucide-react";
import { SegmentedText } from "@/features/vocabulary/ui/SegmentedText";
import type {
  TranscriptSegment,
} from "@/entities/subtitle-session/model/subtitle-session.types";

interface SubtitleListProps {
  segments: TranscriptSegment[];
  showSource?: boolean;
  showTranslated?: boolean;
  fontSize?: string;
  autoScroll?: boolean;
  title?: string;
  emptyText?: string;
  addLabel?: string;
  originalLabel?: string;
  sourceLanguageCode?: string;
  onAnalyze?: (segment: TranscriptSegment, term: string, fromLanguage: string, toLanguage: string) => void;
}

export default function SubtitleList({
  segments,
  showSource = true,
  showTranslated = true,
  fontSize = "24",
  autoScroll = true,
  title = "Realtime Subtitles",
  emptyText = "Subtitles will appear here when available.",
  addLabel = "Add to vocabulary notebook",
  originalLabel = "Original",
  onAnalyze,
  sourceLanguageCode = "",
}: SubtitleListProps) {
  const listRef = useRef<HTMLDivElement>(null);
  const orderedSegments = [...segments].sort(
    (a, b) => a.sequenceNumber - b.sequenceNumber,
  );

  useEffect(() => {
    if (autoScroll) listRef.current?.lastElementChild?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [autoScroll, orderedSegments.length]);

  function formatTimestamp(milliseconds: number | null) {
    if (milliseconds === null) return null;
    const totalSeconds = Math.floor(milliseconds / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${minutes}:${seconds.toString().padStart(2, "0")}`;
  }

  return (
    <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 sm:p-6">
      <h2 className="mb-5 text-lg font-semibold">
        {title}
      </h2>

      {orderedSegments.length === 0 ? (
        <div className="rounded-lg bg-slate-50 py-12 text-center text-slate-500">
          {emptyText}
        </div>
      ) : (
        <div ref={listRef} className="max-h-[560px] space-y-4 overflow-y-auto">
          {orderedSegments.map((segment) => (
            <div
              key={segment.id}
              className="min-w-0 break-words rounded-lg border border-slate-200 p-3 sm:p-4"
            >
              {showSource && <div className="mb-2 text-xs font-medium text-violet-600">
                {originalLabel} · #{segment.sequenceNumber}
                {(segment.startMs !== null || segment.endMs !== null) && (
                  <span className="ml-2 font-normal text-slate-500">
                    {formatTimestamp(segment.startMs)}
                    {segment.startMs !== null &&
                      segment.endMs !== null &&
                      " - "}
                    {formatTimestamp(segment.endMs)}
                  </span>
                )}
              </div>}

              {showSource && <p style={{ fontSize: `${fontSize}px` }} className="text-slate-900"><SegmentedText text={segment.text} languageCode={sourceLanguageCode || "und"} onSelect={(term) => onAnalyze?.(segment, term, sourceLanguageCode, segment.translations[0]?.languageCode || "")}/></p>}

              {onAnalyze && <button type="button" onClick={() => { const selected = window.getSelection()?.toString().trim(); onAnalyze(segment, selected || segment.text, sourceLanguageCode, segment.translations[0]?.languageCode || ""); }} className="mt-2 inline-flex items-center gap-1 rounded-lg border border-indigo-100 px-2.5 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-50"><BookPlus size={13}/> {addLabel}</button>}

              {/* {onAnalyze && <button type="button" onClick={() => { const selected = window.getSelection()?.toString().trim(); onAnalyze(segment, selected || segment.text); }} className="mt-2 inline-flex items-center gap-1 rounded-lg border border-indigo-100 px-2.5 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-50"><BookPlus size={13}/> Add to vocabulary notebook</button>} */}

              {showTranslated && segment.translations.map((translation) => (
                <div
                  key={translation.languageCode}
                  className="mt-3 border-t border-slate-100 pt-3"
                >
                  <div className="mb-1 text-xs font-medium uppercase text-slate-500">
                    {translation.languageCode}
                  </div>
                  <p style={{ fontSize: `${fontSize}px` }} className="text-slate-700">
                    <SegmentedText text={translation.text} languageCode={translation.languageCode} onSelect={(term) => onAnalyze?.(segment, term, translation.languageCode, sourceLanguageCode)}/>
                  </p>
                </div>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
