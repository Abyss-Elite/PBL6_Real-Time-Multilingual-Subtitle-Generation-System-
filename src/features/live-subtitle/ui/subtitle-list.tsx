import type {
  TranscriptSegment,
} from "@/entities/subtitle-session/model/subtitle-session.types";

interface SubtitleListProps {
  segments: TranscriptSegment[];
}

export default function SubtitleList({
  segments,
}: SubtitleListProps) {
  const orderedSegments = [...segments].sort(
    (a, b) => a.sequenceNumber - b.sequenceNumber,
  );

  function formatTimestamp(milliseconds: number | null) {
    if (milliseconds === null) return null;
    const totalSeconds = Math.floor(milliseconds / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${minutes}:${seconds.toString().padStart(2, "0")}`;
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-6">
      <h2 className="mb-5 text-lg font-semibold">
        Realtime Subtitles
      </h2>

      {orderedSegments.length === 0 ? (
        <div className="rounded-lg bg-slate-50 py-12 text-center text-slate-500">
          Subtitles will appear here when available.
        </div>
      ) : (
        <div className="space-y-4">
          {orderedSegments.map((segment) => (
            <div
              key={segment.id}
              className="rounded-lg border border-slate-200 p-4"
            >
              <div className="mb-2 text-xs font-medium text-violet-600">
                Original · #{segment.sequenceNumber}
                {(segment.startMs !== null || segment.endMs !== null) && (
                  <span className="ml-2 font-normal text-slate-500">
                    {formatTimestamp(segment.startMs)}
                    {segment.startMs !== null &&
                      segment.endMs !== null &&
                      " - "}
                    {formatTimestamp(segment.endMs)}
                  </span>
                )}
              </div>

              <p className="text-slate-900">{segment.text}</p>

              {segment.translations.map((translation) => (
                <div
                  key={translation.languageCode}
                  className="mt-3 border-t border-slate-100 pt-3"
                >
                  <div className="mb-1 text-xs font-medium uppercase text-slate-500">
                    {translation.languageCode}
                  </div>
                  <p className="text-slate-700">
                    {translation.text}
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