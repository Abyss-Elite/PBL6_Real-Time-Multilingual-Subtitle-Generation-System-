import LanguageSettings from "@/features/language-settings/ui/language-settings";

export default function Home() {
  return (
    <main className="min-h-screen bg-slate-50 p-6">
      <div className="mx-auto max-w-5xl">
        <LanguageSettings />
      </div>
    </main>
  );
}