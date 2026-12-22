"use client";

import type { Theme } from "@/entities/setting/model/setting.types";

interface AppearanceSettingsProps {
  theme: Theme;
  disabled?: boolean;
  onChange: (theme: Theme) => void;
}

const themes: { value: Theme; label: string }[] = [
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
  { value: "system", label: "System" },
];

export default function AppearanceSettings({
  theme,
  disabled = false,
  onChange,
}: AppearanceSettingsProps) {
  return (
    <div className="space-y-3">
      <label className="block text-sm font-semibold text-slate-900">
        Appearance
      </label>

      <div className="grid grid-cols-3 gap-2 rounded-xl bg-violet-50 p-1">
        {themes.map((item) => (
          <button
            key={item.value}
            type="button"
            disabled={disabled}
            onClick={() => onChange(item.value)}
            aria-pressed={theme === item.value}
            className={`rounded-lg px-3 py-2.5 text-sm font-medium transition disabled:opacity-50 ${
              theme === item.value
                ? "bg-violet-600 text-white shadow-sm"
                : "text-slate-600 hover:bg-violet-100 hover:text-violet-900 dark:text-slate-300 dark:hover:bg-violet-950 dark:hover:text-violet-200"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>
    </div>
  );
}
