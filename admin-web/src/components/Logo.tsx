import { useId } from 'react';

export function LogoMark({ className = 'h-9 w-9' }: { className?: string }) {
  // Unique per instance: a gradient defined inside a hidden copy (e.g. the desktop sidebar) would otherwise not render.
  const gid = `cs-g-${useId().replace(/:/g, '')}`;
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#189d72" />
          <stop offset="1" stopColor="#0b634b" />
        </linearGradient>
      </defs>
      <rect width="40" height="40" rx="11" fill={`url(#${gid})`} />
      <path d="M11 12.5h18a2.5 2.5 0 0 1 2.5 2.5v9a2.5 2.5 0 0 1-2.5 2.5h-8.5L14 31v-4.5h-3A2.5 2.5 0 0 1 8.5 24v-9a2.5 2.5 0 0 1 2.5-2.5z" fill="#fff" />
      <circle cx="15" cy="19.5" r="1.8" fill="#0e7c5d" />
      <circle cx="20" cy="19.5" r="1.8" fill="#0e7c5d" />
      <circle cx="25" cy="19.5" r="1.8" fill="#f6ad2f" />
    </svg>
  );
}

export function Logo({ dark = false, className = '' }: { dark?: boolean; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <LogoMark />
      <span className={`font-display text-[19px] font-bold tracking-tight ${dark ? 'text-white' : 'text-ink-900'}`}>
        Chat<span className={dark ? 'text-brand-300' : 'text-brand-600'}>Saathi</span>
      </span>
    </span>
  );
}
