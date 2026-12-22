"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { DashboardLayout } from "@/widgets/dashboard/DashboardLayout";
import { updateProfile } from "@/features/auth/api/auth.api";
import { translate } from "@/shared/i18n";
import { useAppSettings } from "@/shared/settings/SettingsProvider";
import {
  saveCurrentUser,
  useCurrentUser,
} from "@/entities/user/model/useCurrentUser";

export default function ProfilePage() {
  const router = useRouter();
  const user = useCurrentUser();
  const { preferences } = useAppSettings();
  const t = (key: Parameters<typeof translate>[1]) =>
    translate(preferences.displayLanguage, key);

  const [displayName, setDisplayName] = useState(
  () => user?.displayName || "",
);

  const [message, setMessage] = useState("");

  async function handleSave(
  event: React.FormEvent<HTMLFormElement>,
) {
  event.preventDefault();

  try {
    setMessage("");

    const updatedUser = await updateProfile(displayName);

console.log(
  "Updated user from API:",
  updatedUser,
);

saveCurrentUser(updatedUser);

router.push("/dashboard");
  } catch (error) {
    setMessage(
      error instanceof Error
        ? error.message
        : "Unable to update profile",
    );
  }
}

  return (
    <DashboardLayout>
      <div className="mx-auto max-w-3xl">
        <button
          onClick={() => router.push("/settings")}
          className="mb-6 text-sm font-medium text-[#5B7CFA] hover:underline"
        >
          ← {t("backToSettings")}
        </button>

        <div className="rounded-2xl border border-slate-100 bg-white p-6 shadow-sm md:p-8">
          <div>
            <p className="text-sm text-slate-400">
              {t("account")}
            </p>

            <h1 className="mt-1 text-2xl font-bold text-slate-800">
              {t("editProfile")}
            </h1>

            <p className="mt-2 text-sm text-slate-500">
              {t("updatePersonalInfo")}
            </p>
          </div>

          <form
            onSubmit={handleSave}
            className="mt-8 space-y-6"
          >
            <div className="flex items-center gap-4 rounded-xl bg-[#F7F9FF] p-4">
              <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[#EEF4FF] text-lg font-bold text-[#5B7CFA]">
                {(displayName || "U")
                  .charAt(0)
                  .toUpperCase()}
              </div>

              <div>
                <p className="font-semibold text-slate-700">
                  {displayName || "User"}
                </p>

                <p className="text-sm text-slate-400">
                  AbyssLive user
                </p>
              </div>
            </div>

            <div>
              <label className="text-sm font-medium text-slate-700">
                {t("displayName")}
              </label>

              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder={t("enterDisplayName")}
                required
                className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3 text-slate-800 placeholder:text-slate-400 outline-none transition focus:border-[#5B7CFA]"
              />
            </div>

            <div>
              <label className="text-sm font-medium text-slate-700">
                {t("emailAddress")}
              </label>

              <input
                type="email"
                value={user?.email || ""}
                disabled
                className="mt-2 w-full cursor-not-allowed rounded-xl border border-slate-100 bg-slate-50 px-4 py-3 text-slate-400 outline-none"
              />

              <p className="mt-2 text-xs text-slate-400">
                {t("emailCannotChange")}
              </p>
            </div>

            {message && (
              <div className="rounded-xl bg-green-50 px-4 py-3 text-sm text-green-600">
                {message}
              </div>
            )}

            <div className="flex justify-end gap-3 border-t border-slate-100 pt-6">
              <button
                type="button"
                onClick={() => router.push("/settings")}
                className="rounded-xl border border-slate-200 px-5 py-3 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 dark:hover:bg-slate-800 dark:hover:text-slate-100"
              >
                {t("cancel")}
              </button>

              <button
                type="submit"
                className="rounded-xl bg-[#5B7CFA] px-5 py-3 text-sm font-semibold text-white transition hover:opacity-90"
              >
                {t("saveProfile")}
              </button>
            </div>
          </form>
        </div>
      </div>
    </DashboardLayout>
  );
}
