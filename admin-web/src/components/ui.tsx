import type { ComponentType, ReactNode } from 'react';
import { AlertCircle, CheckCircle2, Loader2 } from 'lucide-react';

type IconType = ComponentType<{ className?: string }>;

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="font-display text-[28px] font-bold leading-tight tracking-tight text-ink-900">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-ink-500">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function ErrorNote({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
      <span>{message}</span>
    </div>
  );
}

export function SuccessNote({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-brand-200 bg-brand-50 px-4 py-3 text-sm text-brand-800">
      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
      <span>{message}</span>
    </div>
  );
}

const STATUS: Record<string, { label: string; cls: string; dot: string }> = {
  OPEN: { label: 'AI handling', cls: 'bg-brand-50 text-brand-700', dot: 'bg-brand-500' },
  HUMAN_HANDOVER: { label: 'Needs team', cls: 'bg-saffron-50 text-saffron-600', dot: 'bg-saffron-500' },
  CLOSED: { label: 'Closed', cls: 'bg-slate-100 text-slate-600', dot: 'bg-slate-400' },
  READY: { label: 'Ready', cls: 'bg-brand-50 text-brand-700', dot: 'bg-brand-500' },
  PROCESSING: { label: 'Processing', cls: 'bg-sky-50 text-sky-700', dot: 'bg-sky-500' },
  FAILED: { label: 'Failed', cls: 'bg-red-50 text-red-700', dot: 'bg-red-500' },
  ACTIVE: { label: 'Active', cls: 'bg-brand-50 text-brand-700', dot: 'bg-brand-500' },
  TRIAL: { label: 'Free trial', cls: 'bg-sky-50 text-sky-700', dot: 'bg-sky-500' },
  DISCONNECTED: { label: 'Disconnected', cls: 'bg-slate-100 text-slate-600', dot: 'bg-slate-400' },
  SUSPENDED: { label: 'Suspended', cls: 'bg-red-50 text-red-700', dot: 'bg-red-500' },
  CANCELLED: { label: 'Cancelled', cls: 'bg-slate-100 text-slate-600', dot: 'bg-slate-400' },
  PAST_DUE: { label: 'Payment due', cls: 'bg-saffron-50 text-saffron-600', dot: 'bg-saffron-500' },
  EXPIRED: { label: 'Expired', cls: 'bg-red-50 text-red-700', dot: 'bg-red-500' },
  NEW: { label: 'New', cls: 'bg-sky-50 text-sky-700', dot: 'bg-sky-500' },
  CONTACTED: { label: 'Contacted', cls: 'bg-violet-50 text-violet-700', dot: 'bg-violet-500' },
  QUALIFIED: { label: 'Qualified', cls: 'bg-saffron-50 text-saffron-600', dot: 'bg-saffron-500' },
  CONVERTED: { label: 'Converted', cls: 'bg-brand-50 text-brand-700', dot: 'bg-brand-500' },
  LOST: { label: 'Lost', cls: 'bg-slate-100 text-slate-600', dot: 'bg-slate-400' },
};

export function StatusBadge({ status }: { status: string }) {
  const s = STATUS[status] ?? { label: status.toLowerCase().replace(/_/g, ' '), cls: 'bg-slate-100 text-slate-600', dot: 'bg-slate-400' };
  return (
    <span className={`chip ${s.cls}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${s.dot}`} />
      {s.label}
    </span>
  );
}

const AVATAR_COLORS = ['bg-brand-100 text-brand-800', 'bg-saffron-100 text-saffron-600', 'bg-sky-100 text-sky-800', 'bg-violet-100 text-violet-800', 'bg-rose-100 text-rose-800', 'bg-teal-100 text-teal-800'];

export function initials(name: string | null | undefined) {
  const n = (name ?? '').trim();
  if (!n) return '#';
  if (/^\+?\d/.test(n)) return n.replace(/\D/g, '').slice(-2);
  return n.split(/\s+/).slice(0, 2).map((p) => p[0]?.toUpperCase() ?? '').join('');
}

export function Avatar({ name, size = 'md' }: { name: string | null | undefined; size?: 'sm' | 'md' | 'lg' }) {
  const key = name ?? '';
  let h = 0;
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0;
  const color = AVATAR_COLORS[h % AVATAR_COLORS.length];
  const dim = size === 'sm' ? 'h-8 w-8 text-xs' : size === 'lg' ? 'h-14 w-14 text-lg' : 'h-10 w-10 text-sm';
  return <span className={`inline-flex shrink-0 items-center justify-center rounded-full font-bold ${dim} ${color}`}>{initials(name)}</span>;
}

export function EmptyState({ icon: Icon, title, text, action }: { icon: IconType; title: string; text: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      <span className="mb-4 inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-600">
        <Icon className="h-6 w-6" />
      </span>
      <div className="font-semibold text-ink-900">{title}</div>
      <p className="mt-1 max-w-sm text-sm text-ink-500">{text}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

/** Settings-style row: description on the left, controls on the right. */
export function Section({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <div className="grid gap-6 border-b border-slate-200/80 py-8 first:pt-0 last:border-0 lg:grid-cols-[280px_minmax(0,1fr)]">
      <div>
        <h2 className="font-semibold text-ink-900">{title}</h2>
        {description && <p className="mt-1 text-sm leading-relaxed text-ink-500">{description}</p>}
      </div>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

export function Spinner({ className = 'h-4 w-4' }: { className?: string }) {
  return <Loader2 className={`animate-spin ${className}`} />;
}

export function PageLoading() {
  return (
    <div className="flex items-center gap-2 py-20 text-sm text-ink-500">
      <Spinner /> Loading…
    </div>
  );
}
