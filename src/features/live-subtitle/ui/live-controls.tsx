"use client";

interface LiveControlsProps {
  status:
    | "idle"
    | "starting"
    | "active"
    | "stopping"
    | "completed"
    | "failed";
  onStart: () => void;
  onStop: () => void;
  connectionState?: "disconnected" | "connecting" | "open" | "error";
  startDisabled?: boolean;
  labels?: { title: string; start: string; stop: string; starting: string; sse: string };
}

export default function LiveControls({
  status,
  onStart,
  onStop,
  connectionState,
  startDisabled = false,
  labels = { title: "Live Controls", start: "Start", stop: "Stop", starting: "Starting...", sse: "SSE" },
}: LiveControlsProps) {
  const isActive = status === "active";
  const isLoading = status === "starting" || status === "stopping";

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3 sm:items-center">
        <h2 className="text-lg font-semibold">{labels.title}</h2>
        <div className="text-right">
          <div className="text-sm capitalize text-slate-500">{status}</div>
          {connectionState && (
            <div className="text-xs text-slate-400">
              {labels.sse}: {connectionState}
            </div>
          )}
        </div>
      </div>

      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={onStart}
          disabled={isActive || isLoading || startDisabled}
          className="rounded-lg bg-violet-600 px-6 py-2.5 font-medium text-white disabled:cursor-not-allowed disabled:opacity-50"
        >
          {status === "starting" ? labels.starting : labels.start}
        </button>

        <button
          type="button"
          onClick={onStop}
          disabled={!isActive}
          className="rounded-lg border border-slate-300 px-6 py-2.5 font-medium text-slate-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {labels.stop}
        </button>
      </div>
    </div>
  );
}
