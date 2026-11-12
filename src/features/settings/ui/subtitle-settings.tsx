"use client";

import type {
  SubtitleFontSize,
} from "@/entities/setting/model/setting.types";

interface SubtitleSettingsProps {
  fontSize: SubtitleFontSize;
  saveTranscriptHistory: boolean;
  disabled?: boolean;
  onFontSizeChange: (size: SubtitleFontSize) => void;
  onHistoryChange: (enabled: boolean) => void;
}

const sizes: {
  value: SubtitleFontSize;
  label: string;
}[] = [
  { value: "small", label: "Small" },
  { value: "medium", label: "Medium" },
  { value: "large", label: "Large" },
];

export default function SubtitleSettings({
  fontSize,
  saveTranscriptHistory,
  disabled = false,
  onFontSizeChange,
  onHistoryChange,
}: SubtitleSettingsProps) {
  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <label className="block text-sm font-semibold text-slate-900">
          Subtitle Font Size
        </label>

        <div className="grid grid-cols-3 gap-2">
          {sizes.map((size) => (
            <button
              key={size.value}
              type="button"
              disabled={disabled}
              onClick={() => onFontSizeChange(size.value)}
              aria-pressed={fontSize === size.value}
              className={`rounded-xl border px-3 py-3 text-sm transition disabled:opacity-50 ${
                fontSize === size.value
                  ? "border-violet-600 bg-violet-50 font-semibold text-violet-700"
                  : "border-slate-200 text-slate-600 hover:border-violet-300"
              }`}
            >
              {size.label}
            </button>
          ))}
        </div>

        <div className="rounded-xl bg-slate-900 p-5 text-center text-white">
          <p
            className={
              fontSize === "small"
                ? "text-sm"
                : fontSize === "large"
                  ? "text-2xl"
                  : "text-lg"
            }
          >
            This is a subtitle preview.
          </p>
        </div>
      </div>

      <div className="flex items-center justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-slate-900">
            Save Transcript History
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Keep transcripts for later review.
          </p>
        </div>

        <input
          type="checkbox"
          checked={saveTranscriptHistory}
          disabled={disabled}
          onChange={(event) =>
            onHistoryChange(event.target.checked)
          }
          className="h-5 w-5 accent-violet-600"
        />
      </div>
    </div>
  );
}