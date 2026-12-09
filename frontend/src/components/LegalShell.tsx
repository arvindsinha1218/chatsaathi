import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Logo } from './Logo';
import { LEGAL } from '../legal';

/** Simple public page frame for the privacy policy and account-deletion pages. */
export function LegalShell({ title, updated, children }: { title: string; updated?: string; children: ReactNode }) {
  return (
    <div className="min-h-screen bg-white">
      <header className="border-b border-slate-200/70">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-5 py-4">
          <Link to="/"><Logo /></Link>
          <nav className="flex gap-4 text-sm font-semibold text-ink-600">
            <Link to="/privacy" className="hover:text-brand-700">Privacy</Link>
            <Link to="/delete-account" className="hover:text-brand-700">Delete account</Link>
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-5 py-10">
        <h1 className="font-display text-3xl font-bold tracking-tight text-ink-900 sm:text-4xl">{title}</h1>
        {updated && <p className="mt-2 text-sm text-ink-500">Effective from {updated}</p>}
        <div className="legal mt-8">{children}</div>
      </main>
      <footer className="border-t border-slate-200/70">
        <div className="mx-auto max-w-3xl px-5 py-6 text-sm text-ink-500">© {new Date().getFullYear()} {LEGAL.companyName}. All rights reserved.</div>
      </footer>
    </div>
  );
}
