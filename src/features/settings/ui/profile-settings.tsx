"use client";

import { useState } from "react";

interface ProfileSettingsProps {
  displayName: string | null;
  email: string;
  disabled?: boolean;
  onSave: (displayName: string) => Promise<void>;
}

export default function ProfileSettings({
  displayName,
  email,
  disabled = false,
  onSave,
}: ProfileSettingsProps) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(displayName ?? "");

  async function handleSave() {
    const value = name.trim();

    if (!value || value.length > 100) return;

    await onSave(value);
    setEditing(false);
  }

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="border-b border-slate-200 px-6 py-5">
        <h2 className="text-xl font-semibold text-slate-900">
          Profile
        </h2>
      </div>

      <div className="space-y-5 p-6">
        <div>
          <label className="mb-2 block text-sm font-medium text-slate-900">
            Email
          </label>
          <p className="text-sm text-slate-500">{email}</p>
        </div>

        <div>
          <label
            htmlFor="display-name"
            className="mb-2 block text-sm font-medium text-slate-900"
          >
            Display Name
          </label>

          {editing ? (
            <div className="flex flex-wrap gap-2">
              <input
                id="display-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                maxLength={100}
                className="min-w-0 flex-1 rounded-xl border border-slate-300 px-4 py-3 outline-none focus:border-violet-500"
              />

              <button
                type="button"
                disabled={disabled || !name.trim()}
                onClick={() => void handleSave()}
                className="rounded-xl bg-violet-600 px-4 py-2 text-white disabled:opacity-50"
              >
                Save
              </button>

              <button
                type="button"
                onClick={() => {
                  setName(displayName ?? "");
                  setEditing(false);
                }}
                className="rounded-xl border border-slate-300 px-4 py-2"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={disabled}
              onClick={() => {
                setName(displayName ?? "");
                setEditing(true);
              }}
              className="flex w-full items-center justify-between rounded-xl border border-slate-300 px-4 py-3 text-left hover:border-violet-400 disabled:opacity-50"
            >
              <span>{displayName || "Add display name"}</span>
              <span aria-hidden="true">✎</span>
            </button>
          )}
        </div>
      </div>
    </section>
  );
}