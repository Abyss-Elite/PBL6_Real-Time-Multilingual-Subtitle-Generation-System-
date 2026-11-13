interface WelcomeCardProps {
  name: string;
}

export function WelcomeCard({ name }: WelcomeCardProps) {
  return (
    <section className="rounded-2xl bg-[#EEF4FF] p-6 md:p-8">
      <p className="text-sm font-medium text-[#5B7CFA]">
        Welcome back
      </p>

      <h1 className="mt-2 text-2xl font-bold text-slate-800 md:text-3xl">
        Good to see you, {name}! 👋
      </h1>

      <p className="mt-3 max-w-xl text-sm leading-6 text-slate-500">
        Ready to break language barriers? Start a new session and
        get real-time multilingual subtitles.
      </p>

      <div className="mt-6">
        <a
          href="/live"
          className="inline-flex rounded-xl bg-[#5B7CFA] px-5 py-3 text-sm font-semibold text-white transition hover:opacity-90"
        >
          Start a live session
        </a>
      </div>
    </section>
  );
}