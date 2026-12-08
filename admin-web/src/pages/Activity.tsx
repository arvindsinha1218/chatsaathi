import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { History, Search } from 'lucide-react';
import { api, type AdminAuditRow } from '../api';
import { auditLabel } from '../lib/auditLabels';
import { EmptyState, ErrorNote, PageHeader } from '../components/ui';

export default function AdminActivity() {
  const [rows, setRows] = useState<AdminAuditRow[]>([]);
  const [query, setQuery] = useState('');
  const [adminOnly, setAdminOnly] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<AdminAuditRow[]>('/admin/audit?limit=500').then(setRows).catch((e) => setError(e.message));
  }, []);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((a) => (!adminOnly || a.action.startsWith('ADMIN_') || (a.details ?? '').includes('via=admin'))
      && (!q || `${auditLabel(a.action)} ${a.tenantName ?? ''} ${a.userEmail ?? ''} ${a.details ?? ''}`.toLowerCase().includes(q)));
  }, [rows, query, adminOnly]);

  return (
    <div>
      <PageHeader title="Activity log" subtitle="Sign-ups, sign-ins, WhatsApp connections, data exports and admin actions. Latest 500 entries." />
      <ErrorNote message={error} />
      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 px-5 py-3.5">
          <div className="relative w-full max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input id="activity-search" className="input py-2 pl-9" placeholder="Search business, email or action" value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>
          <label className="flex items-center gap-2 text-sm text-ink-600">
            <input id="admin-only" type="checkbox" className="h-4 w-4 accent-brand-600" checked={adminOnly} onChange={(e) => setAdminOnly(e.target.checked)} />
            Admin actions only
          </label>
          <span className="ml-auto text-sm text-ink-500">{visible.length} entries</span>
        </div>
        {visible.length === 0 ? <EmptyState icon={History} title="Nothing found" text="Try a different search." /> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead>
                <tr className="border-b border-slate-100 text-left text-xs font-semibold uppercase tracking-wide text-ink-500">
                  <th className="px-5 py-3">When</th><th className="px-5 py-3">What</th><th className="px-5 py-3">Business</th><th className="px-5 py-3">By</th><th className="px-5 py-3">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visible.map((a) => (
                  <tr key={a.id} className="align-top">
                    <td className="whitespace-nowrap px-5 py-3 text-xs tabular-nums text-ink-500">{new Date(a.createdAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</td>
                    <td className={`px-5 py-3 font-medium ${a.action.startsWith('ADMIN_') ? 'text-saffron-600' : ''}`}>{auditLabel(a.action)}</td>
                    <td className="px-5 py-3">{a.tenantId && a.tenantName ? <Link to={`/businesses/${a.tenantId}`} className="text-brand-700 hover:underline">{a.tenantName}</Link> : '—'}</td>
                    <td className="px-5 py-3 text-xs text-ink-600">{a.userEmail ?? 'system'}</td>
                    <td className="max-w-xs px-5 py-3 text-xs text-ink-500"><div className="line-clamp-2 break-all">{a.details ?? ''}</div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
