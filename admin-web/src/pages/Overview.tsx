import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Bot, Building2, CreditCard, MessageSquareText, Smartphone, UserX, Users } from 'lucide-react';
import { api, formatDate, timeAgo, type AdminAuditRow, type AdminStats, type AdminTenantRow } from '../api';
import { auditLabel } from '../lib/auditLabels';
import { EmptyState, ErrorNote, PageHeader, StatusBadge } from '../components/ui';
import { subscriptionState } from './Businesses';

function Tile({ icon: Icon, label, value, hint, tone }: { icon: typeof Bot; label: string; value: number | string; hint?: string; tone: string }) {
  return (
    <div className="card p-5">
      <div className="flex items-start justify-between">
        <div className="text-sm font-medium text-ink-500">{label}</div>
        <span className={`inline-flex h-9 w-9 items-center justify-center rounded-xl ${tone}`}><Icon className="h-[18px] w-[18px]" /></span>
      </div>
      <div className="mt-3 font-display text-[30px] font-bold leading-none tabular-nums">{typeof value === 'number' ? value.toLocaleString('en-IN') : value}</div>
      {hint && <div className="mt-2 text-xs text-ink-500">{hint}</div>}
    </div>
  );
}

export default function AdminOverview() {
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [recent, setRecent] = useState<AdminTenantRow[]>([]);
  const [activity, setActivity] = useState<AdminAuditRow[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<AdminStats>('/admin/stats').then(setStats).catch((e) => setError(e.message));
    api<AdminTenantRow[]>('/admin/tenants').then((r) => setRecent(r.slice(0, 6))).catch(() => undefined);
    api<AdminAuditRow[]>('/admin/audit?limit=8').then(setActivity).catch(() => undefined);
  }, []);

  const s = stats;
  return (
    <div>
      <PageHeader title="Platform overview" subtitle="All businesses using ChatSaathi." />
      <ErrorNote message={error} />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Tile icon={Building2} label="Businesses" value={s?.businesses ?? '–'} hint={s ? `${s.newBusinesses7d} new in the last 7 days` : undefined} tone="bg-sky-50 text-sky-600" />
        <Tile icon={CreditCard} label="Active subscriptions" value={s?.usableSubscriptions ?? '–'} hint={s ? `${s.paid} paid · ${s.trials} on trial` : undefined} tone="bg-brand-50 text-brand-600" />
        <Tile icon={Users} label="Business users" value={s?.users ?? '–'} hint={s ? `${s.connectedNumbers} WhatsApp numbers connected` : undefined} tone="bg-violet-50 text-violet-600" />
        <Tile icon={UserX} label="Suspended businesses" value={s?.suspended ?? '–'} tone="bg-red-50 text-red-600" />
        <Tile icon={MessageSquareText} label="Messages today" value={s?.messagesToday ?? '–'} hint="Across all businesses" tone="bg-sky-50 text-sky-600" />
        <Tile icon={Bot} label="AI replies this month" value={s?.aiRepliesThisMonth ?? '–'} tone="bg-brand-50 text-brand-600" />
        <Tile icon={Smartphone} label="WhatsApp numbers" value={s?.connectedNumbers ?? '–'} hint="Active connections" tone="bg-saffron-50 text-saffron-600" />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-5">
        <div className="card overflow-hidden xl:col-span-3">
          <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
            <h2 className="font-semibold">Newest businesses</h2>
            <Link to="/businesses" className="inline-flex items-center gap-1 text-sm font-semibold text-brand-700 hover:underline">All businesses <ArrowRight className="h-4 w-4" /></Link>
          </div>
          {recent.length === 0 ? <EmptyState icon={Building2} title="No businesses yet" text="Businesses appear here when they sign up." /> : (
            <ul className="divide-y divide-slate-100">
              {recent.map((t) => {
                const st = subscriptionState(t);
                return (
                  <li key={t.id}>
                    <Link to={`/businesses/${t.id}`} className="flex items-center gap-4 px-6 py-3.5 hover:bg-slate-50">
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-semibold">{t.name}</div>
                        <div className="truncate text-xs text-ink-500">{t.ownerEmail ?? 'No owner'} · joined {formatDate(t.createdAt)}</div>
                      </div>
                      {t.status === 'SUSPENDED' ? <StatusBadge status="SUSPENDED" /> : <StatusBadge status={st} />}
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="card overflow-hidden xl:col-span-2">
          <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
            <h2 className="font-semibold">Recent activity</h2>
            <Link to="/activity" className="inline-flex items-center gap-1 text-sm font-semibold text-brand-700 hover:underline">Activity log <ArrowRight className="h-4 w-4" /></Link>
          </div>
          <ul className="divide-y divide-slate-100">
            {activity.map((a) => (
              <li key={a.id} className="px-6 py-3">
                <div className="flex items-center justify-between gap-2 text-sm">
                  <span className={`font-medium ${a.action.startsWith('ADMIN_') ? 'text-saffron-600' : ''}`}>{auditLabel(a.action)}</span>
                  <span className="shrink-0 text-xs text-ink-500">{timeAgo(a.createdAt)}</span>
                </div>
                <div className="truncate text-xs text-ink-500">{a.tenantName ?? '—'}{a.userEmail ? ` · ${a.userEmail}` : ''}</div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
