"use client";

import { useState } from "react";
import LanguageSettings from "@/features/language-settings/ui/language-settings";

export default function Home() {
  const [sourceLanguage, setSourceLanguage] = useState("vi");
  const [targetLanguages, setTargetLanguages] = useState<string[]>([]);

  return (
    <main className="min-h-screen bg-slate-50 p-6">
      <div className="mx-auto max-w-5xl">
        <LanguageSettings
          sourceLanguage={sourceLanguage}
          targetLanguages={targetLanguages}
          onSourceChange={setSourceLanguage}
          onTargetLanguagesChange={setTargetLanguages}
        />
      </div>
    </main>
  );
}