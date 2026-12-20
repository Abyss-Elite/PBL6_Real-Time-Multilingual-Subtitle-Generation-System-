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
}

export default function LiveControls({
  status,
  onStart,
  onStop,
  connectionState,
}: LiveControlsProps) {
  const isActive = status === "active";
  const isLoading = status === "starting" || status === "stopping";

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-6">
      <div className="mb-5 flex items-center justify-between">
        <h2 className="text-lg font-semibold">Live Controls</h2>
        <div className="text-right">
          <div className="text-sm capitalize text-slate-500">{status}</div>
          {connectionState && (
            <div className="text-xs text-slate-400">
              SSE: {connectionState}
            </div>
          )}
        </div>
      </div>

      <div className="flex gap-3">
        <button
          type="button"
          onClick={onStart}
          disabled={isActive || isLoading}
          className="rounded-lg bg-violet-600 px-6 py-2.5 font-medium text-white disabled:cursor-not-allowed disabled:opacity-50"
        >
          {status === "starting" ? "Starting..." : "Start"}
        </button>

        <button
          type="button"
          onClick={onStop}
          disabled={!isActive}
          className="rounded-lg border border-slate-300 px-6 py-2.5 font-medium text-slate-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Stop
        </button>
      </div>
    </div>
  );
}