import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Building2, Search } from 'lucide-react';
import { api, formatDate, timeAgo, type AdminTenantRow } from '../api';
import { EmptyState, ErrorNote, PageHeader, StatusBadge } from '../components/ui';

/** TRIAL / ACTIVE (paid) / EXPIRED / CANCELLED, from the latest subscription. */
export function subscriptionState(t: Pick<AdminTenantRow, 'subscriptionStatus' | 'subscriptionUsable'>): string {
  if (!t.subscriptionStatus) return 'EXPIRED';
  if (t.subscriptionStatus === 'CANCELLED') return 'CANCELLED';
  return t.subscriptionUsable ? t.subscriptionStatus : 'EXPIRED';
}

const PLAN_NAMES: Record<string, string> = { STARTER: 'Starter', GROWTH: 'Growth', BUSINESS_PRO: 'Business Pro' };
export const planName = (code: string | null) => (code ? PLAN_NAMES[code] ?? code : '—');

const FILTERS = [
  { key: '', label: 'All' },
  { key: 'TRIAL', label: 'On trial' },
  { key: 'ACTIVE', label: 'Paid' },
  { key: 'EXPIRED', label: 'Expired' },
  { key: 'SUSPENDED', label: 'Suspended' },
];

export default function AdminBusinesses() {
  const navigate = useNavigate();
  const [rows, setRows] = useState<AdminTenantRow[]>([]);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  // Server-side search (name, slug, user email or name), debounced.
  useEffect(() => {
    const t = setTimeout(() => {
      setLoading(true);
      api<AdminTenantRow[]>(`/admin/tenants${query.trim() ? `?q=${encodeURIComponent(query.trim())}` : ''}`)
        .then(setRows).catch((e) => setError(e.message)).finally(() => setLoading(false));
    }, 250);
    return () => clearTimeout(t);
  }, [query]);

  const visible = useMemo(() => rows.filter((t) => {
    if (!filter) return true;
    if (filter === 'SUSPENDED') return t.status === 'SUSPENDED';
    return t.status === 'ACTIVE' && subscriptionState(t) === filter;
  }), [rows, filter]);

  const count = (key: string) => (key ? rows.filter((t) => (key === 'SUSPENDED' ? t.status === 'SUSPENDED' : t.status === 'ACTIVE' && subscriptionState(t) === key)).length : rows.length);

  return (
    <div>
      <PageHeader title="Businesses" subtitle="Every business that has signed up, newest first." />
      <ErrorNote message={error} />

      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 px-5 py-3.5">
          <div className="relative w-full max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input id="admin-search" className="input py-2 pl-9" placeholder="Search business, owner name or email" value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>
          <div className="flex flex-wrap gap-1">
            {FILTERS.map((f) => (
              <button key={f.key || 'all'} onClick={() => setFilter(f.key)}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold ${filter === f.key ? 'bg-ink-900 text-white' : 'text-ink-600 hover:bg-slate-100'}`}>
                {f.label} <span className="opacity-60">{count(f.key)}</span>
              </button>
            ))}
          </div>
        </div>

        {!loading && visible.length === 0 ? (
          <EmptyState icon={Building2} title="No businesses found" text={query ? 'Try another name or email.' : 'Businesses appear here when they sign up.'} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-sm">
              <thead>
                <tr className="border-b border-slate-100 text-left text-xs font-semibold uppercase tracking-wide text-ink-500">
                  <th className="px-5 py-3">Business</th>
                  <th className="px-5 py-3">Plan</th>
                  <th className="px-5 py-3 text-right">Users</th>
                  <th className="px-5 py-3 text-right">WhatsApp</th>
                  <th className="px-5 py-3 text-right">AI replies (month)</th>
                  <th className="px-5 py-3">Last activity</th>
                  <th className="px-5 py-3">Joined</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visible.map((t) => {
                  const st = subscriptionState(t);
                  return (
                    <tr key={t.id} onClick={() => navigate(`/businesses/${t.id}`)} className="cursor-pointer hover:bg-slate-50">
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold">{t.name}</span>
                          {t.status === 'SUSPENDED' && <StatusBadge status="SUSPENDED" />}
                        </div>
                        <div className="text-xs text-ink-500">{t.ownerName ?? '—'} · {t.ownerEmail ?? 'no owner'}</div>
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-2"><span className="font-medium">{planName(t.plan)}</span><StatusBadge status={st} /></div>
                        {t.periodEnd && <div className="text-xs text-ink-500">{st === 'EXPIRED' ? 'Ended' : 'Until'} {formatDate(t.periodEnd)}</div>}
                      </td>
                      <td className="px-5 py-3.5 text-right tabular-nums">{t.userCount}</td>
                      <td className="px-5 py-3.5 text-right tabular-nums">{t.connectedNumbers}</td>
                      <td className="px-5 py-3.5 text-right tabular-nums">{t.aiRepliesThisMonth.toLocaleString('en-IN')}</td>
                      <td className="px-5 py-3.5 text-xs text-ink-500">{t.lastActivityAt ? timeAgo(t.lastActivityAt) : 'No messages yet'}</td>
                      <td className="px-5 py-3.5 text-xs text-ink-500">{formatDate(t.createdAt)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
