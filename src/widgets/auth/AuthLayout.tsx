import { ReactNode } from "react";
import { Headphones, WavesHorizontal } from "lucide-react";

interface AuthLayoutProps {
  children: ReactNode;
  title: string;
  subtitle: string;
}

export function AuthLayout({
  children,
  title,
  subtitle,
}: AuthLayoutProps) {
  return (
    <main className="min-h-screen bg-[#F7F9FF] p-6 flex items-center justify-center">
      <div className="w-full max-w-5xl min-h-[620px] bg-white rounded-2xl shadow-sm border border-slate-100 grid grid-cols-1 md:grid-cols-2 overflow-hidden">
        
        {/* Left side */}
        <section className="bg-[#EEF4FF] p-10 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2">
              <div className="text-[#5B7CFA] text-xl font-bold">
                <WavesHorizontal aria-hidden="true" size={22} />
              </div>

              <h1 className="text-lg font-bold text-[#5B7CFA]">
                LinguaLive
              </h1>
            </div>

            <p className="mt-6 text-sm text-slate-500 max-w-xs">
              Break language barriers with real-time subtitles.
            </p>
          </div>

          <div className="flex-1 flex items-center justify-center">
            <div className="w-64 h-64 rounded-full bg-[#EDE7FF] flex items-center justify-center">
              <Headphones aria-hidden="true" size={56} strokeWidth={1.5} />
            </div>
          </div>

          <p className="text-xs text-slate-400">
            Learn. Listen. Understand.
          </p>
        </section>

        {/* Right side */}
        <section className="p-8 md:p-12 flex flex-col justify-center">
          <div className="max-w-sm w-full mx-auto">
            <h2 className="text-2xl font-bold text-slate-800">
              {title}
            </h2>

            <p className="mt-2 text-sm text-slate-500">
              {subtitle}
            </p>

            <div className="mt-8">
              {children}
            </div>
          </div>
        </section>

      </div>
    </main>
  );
}
