import Link from "next/link";
import { ArrowRight, AudioLines, Globe2, Languages, ShieldCheck, Sparkles } from "lucide-react";

export default function Home() {
  return (
    <main className="min-h-screen overflow-hidden bg-[#f7f9ff] text-slate-900">
      <header className="relative z-10 mx-auto flex max-w-7xl items-center justify-between px-6 py-6 lg:px-10">
        <Link href="/" className="flex items-center gap-3 font-bold text-[#4665dd]">
          <span className="grid h-10 w-10 place-items-center rounded-2xl bg-[#5875ef] text-white shadow-lg shadow-blue-200"><AudioLines size={21}/></span>
          <span className="text-xl tracking-tight">AbyssLive</span>
        </Link>
        <nav className="flex items-center gap-3">
          <Link href="/login" className="rounded-xl px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-white">Log in</Link>
          <Link href="/register" className="rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-slate-200 transition hover:-translate-y-0.5">Create account</Link>
        </nav>
      </header>

      <section className="relative mx-auto grid max-w-7xl items-center gap-14 px-6 pb-20 pt-10 lg:grid-cols-[1.04fr_.96fr] lg:px-10 lg:pb-28 lg:pt-20">
        <div className="pointer-events-none absolute -left-48 top-0 h-[34rem] w-[34rem] rounded-full bg-blue-200/40 blur-3xl" />
        <div className="relative">
          <div className="mb-7 inline-flex items-center gap-2 rounded-full border border-blue-100 bg-white/80 px-3.5 py-2 text-xs font-semibold text-[#4d68d7] shadow-sm"><Sparkles size={14}/> Words that bring people together</div>
          <h1 className="max-w-2xl text-5xl font-semibold leading-[1.05] tracking-[-.055em] text-slate-950 sm:text-6xl lg:text-7xl">Every voice,<br/><span className="text-[#5b76ed]">understood.</span></h1>
          <p className="mt-7 max-w-xl text-lg leading-8 text-slate-600">Live captions and translation that help conversations move naturally across languages.</p>
          <div className="mt-9 flex flex-col gap-3 sm:flex-row">
            <Link href="/live-subtitles" className="group inline-flex items-center justify-center gap-2 rounded-2xl bg-[#5875ef] px-6 py-4 font-semibold text-white shadow-xl shadow-blue-200 transition hover:-translate-y-0.5 hover:bg-[#4967e0]">Try Live Subtitle <ArrowRight className="transition group-hover:translate-x-1" size={18}/></Link>
            <Link href="/register" className="inline-flex items-center justify-center rounded-2xl border border-slate-200 bg-white px-6 py-4 font-semibold text-slate-700 shadow-sm transition hover:border-blue-200 hover:text-[#4d68d7]">Explore all features</Link>
          </div>
          <p className="mt-4 text-sm text-slate-500">Start instantly as a guest. No account needed for live captions.</p>
        </div>

        <div className="relative mx-auto w-full max-w-xl">
          <div className="absolute -right-5 -top-6 h-28 w-28 rounded-full border border-blue-200/70" />
          <div className="absolute -bottom-7 -left-7 h-24 w-24 rounded-full bg-violet-100" />
          <div className="relative rounded-[2rem] border border-white bg-white/80 p-4 shadow-[0_32px_100px_-35px_rgba(63,85,168,.35)] backdrop-blur sm:p-6">
            <div className="flex items-center justify-between border-b border-slate-100 px-2 pb-5">
              <div><p className="text-sm font-semibold">Live session</p><p className="mt-1 text-xs text-slate-400">English <span className="px-1">→</span> Vietnamese</p></div>
              <span className="flex items-center gap-2 rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700"><span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500"/> Listening</span>
            </div>
            <div className="space-y-5 px-2 py-7">
              <div className="flex gap-3"><span className="mt-1 grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-blue-50 text-[#5875ef]"><AudioLines size={17}/></span><div><p className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">Original</p><p className="text-lg font-medium leading-7 text-slate-800">Good morning, everyone. Let&apos;s get started.</p></div></div>
              <div className="ml-12 rounded-2xl bg-[#f1f4ff] p-4"><p className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-[#7387dc]">Translation</p><p className="text-lg font-medium leading-7 text-slate-800">Chào buổi sáng mọi người. Chúng ta bắt đầu nhé.</p></div>
            </div>
            <div className="flex items-center justify-between rounded-2xl bg-slate-50 px-4 py-3"><div className="flex items-center gap-2 text-sm text-slate-500"><span className="flex h-5 items-end gap-0.5"><i className="h-2 w-1 rounded bg-blue-400"/><i className="h-4 w-1 rounded bg-blue-500"/><i className="h-3 w-1 rounded bg-blue-400"/><i className="h-5 w-1 rounded bg-blue-500"/></span> Voice detected</div><span className="text-xs font-medium text-slate-400">Real-time</span></div>
          </div>
        </div>
      </section>

      <section className="border-y border-slate-100 bg-white/70">
        <div className="mx-auto grid max-w-7xl gap-8 px-6 py-10 sm:grid-cols-3 lg:px-10">
          <div className="flex gap-4"><span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-blue-50 text-[#5875ef]"><AudioLines size={20}/></span><div><h2 className="font-semibold">Live subtitles</h2><p className="mt-1 text-sm leading-6 text-slate-500">Clear captions as the conversation happens.</p></div></div>
          <div className="flex gap-4"><span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-violet-50 text-violet-600"><Languages size={20}/></span><div><h2 className="font-semibold">Many languages</h2><p className="mt-1 text-sm leading-6 text-slate-500">Follow along in the language that feels right.</p></div></div>
          <div className="flex gap-4"><span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-emerald-50 text-emerald-600"><Globe2 size={20}/></span><div><h2 className="font-semibold">Rooms that connect</h2><p className="mt-1 text-sm leading-6 text-slate-500">Sign in to host and join multilingual rooms.</p></div></div>
        </div>
      </section>
      <footer className="mx-auto flex max-w-7xl items-center justify-between px-6 py-6 text-xs text-slate-400 lg:px-10"><span>© 2026 AbyssLive</span><span className="flex items-center gap-1.5"><ShieldCheck size={14}/> Your conversations, made clearer</span></footer>
    </main>
  );
}
