import { Flame, Languages, Snowflake, Sun } from 'lucide-react';

export type Temperature = 'HOT' | 'WARM' | 'COLD';

export const TEMPERATURES: { key: Temperature; label: string; icon: typeof Flame; tone: string }[] = [
  { key: 'HOT', label: 'Hot', icon: Flame, tone: 'bg-rose-50 text-rose-700 border-rose-100' },
  { key: 'WARM', label: 'Warm', icon: Sun, tone: 'bg-saffron-50 text-saffron-600 border-saffron-100' },
  { key: 'COLD', label: 'Cold', icon: Snowflake, tone: 'bg-sky-50 text-sky-700 border-sky-100' },
];

const byKey = (t: string | null | undefined) => TEMPERATURES.find((x) => x.key === t);

/** "Hot / Warm / Cold" chip for a lead, as judged by the AI or set by the team. */
export function TemperatureBadge({ value, compact = false }: { value: string | null | undefined; compact?: boolean }) {
  const t = byKey(value);
  if (!t) return null;
  const Icon = t.icon;
  return (
    <span className={`chip border ${t.tone}`} title={`${t.label} lead`}>
      <Icon className="h-3 w-3" /> {compact ? null : t.label}
    </span>
  );
}

/** Lets the team correct the AI's judgement. */
export function TemperatureSelect({ value, onChange }: { value: string; onChange: (t: Temperature) => void }) {
  const t = byKey(value) ?? TEMPERATURES[1];
  return (
    <select aria-label="Lead temperature" className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold outline-none ${t.tone}`}
      value={t.key} onChange={(e) => onChange(e.target.value as Temperature)}>
      {TEMPERATURES.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}
    </select>
  );
}

const LANGUAGE_NAMES: Record<string, string> = {
  en: 'English', hi: 'Hindi', bn: 'Bengali', ta: 'Tamil', te: 'Telugu', mr: 'Marathi', gu: 'Gujarati', kn: 'Kannada',
  ml: 'Malayalam', pa: 'Punjabi', or: 'Odia', ur: 'Urdu', as: 'Assamese', ne: 'Nepali', ar: 'Arabic', fr: 'French',
  es: 'Spanish', de: 'German',
};

/** Human name for an ISO 639-1 code ("hi" → "Hindi"); unknown codes are shown upper-cased. */
export function languageName(code: string | null | undefined): string | null {
  if (!code) return null;
  const c = code.toLowerCase().split(/[-_]/)[0];
  return LANGUAGE_NAMES[c] ?? c.toUpperCase();
}

export function LanguageBadge({ code }: { code: string | null | undefined }) {
  const name = languageName(code);
  if (!name) return null;
  return (
    <span className="chip bg-slate-100 text-slate-600" title="Language the customer writes in">
      <Languages className="h-3 w-3" /> {name}
    </span>
  );
}

/** "PRICING_ENQUIRY" → "Pricing enquiry". */
export function intentLabel(intent: string | null | undefined): string | null {
  if (!intent || intent === 'OTHER' || intent === 'UNKNOWN') return null;
  const s = intent.replace(/_/g, ' ').toLowerCase();
  return s.charAt(0).toUpperCase() + s.slice(1);
}
