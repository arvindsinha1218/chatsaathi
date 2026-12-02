import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Check } from 'lucide-react';
import { Logo } from './Logo';
import { PhoneChat } from './PhoneChat';

const POINTS = ['Instant answers from your own information', 'Every lead saved automatically', 'Your team steps in only when needed'];

export function AuthShell({ title, subtitle, children, footer }: { title: string; subtitle: string; children: ReactNode; footer: ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="flex flex-col px-5 py-6 sm:px-10">
        <Link to="/"><Logo /></Link>
        <div className="flex flex-1 items-center justify-center py-10">
          <div className="w-full max-w-[400px]">
            <h1 className="font-display text-3xl font-bold tracking-tight">{title}</h1>
            <p className="mt-2 text-ink-500">{subtitle}</p>
            <div className="mt-8">{children}</div>
            <div className="mt-6 text-center text-sm text-ink-500">{footer}</div>
          </div>
        </div>
      </div>
      <div className="relative hidden overflow-hidden bg-ink-950 lg:flex lg:flex-col lg:justify-center lg:px-14">
        <div className="pointer-events-none absolute -right-24 -top-24 h-96 w-96 rounded-full bg-brand-600/30 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -left-10 h-80 w-80 rounded-full bg-saffron-500/15 blur-3xl" />
        <div className="relative flex items-center gap-10 xl:gap-14">
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-4xl font-bold leading-tight tracking-tight text-white">Your AI employee on WhatsApp</h2>
            <ul className="mt-8 space-y-4">
              {POINTS.map((p) => (
                <li key={p} className="flex items-center gap-3 text-slate-200">
                  <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-brand-500/20"><Check className="h-3.5 w-3.5 text-brand-300" /></span>
                  {p}
                </li>
              ))}
            </ul>
          </div>
          <PhoneChat className="hidden shrink-0 scale-95 xl:block" />
        </div>
      </div>
    </div>
  );
}
