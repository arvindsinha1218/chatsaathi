import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Download, Plus, Search, Sparkles, UserPlus, X } from 'lucide-react';
import { api, download, timeAgo, type Lead } from '../api';
import { Avatar, EmptyState, ErrorNote, PageHeader } from '../components/ui';
import { TEMPERATURES, TemperatureSelect } from '../components/aiInsights';

const STAGES = [
  { key: 'NEW', label: 'New', bar: 'bg-sky-500' },
  { key: 'CONTACTED', label: 'Contacted', bar: 'bg-violet-500' },
  { key: 'QUALIFIED', label: 'Qualified', bar: 'bg-saffron-500' },
  { key: 'CONVERTED', label: 'Converted', bar: 'bg-brand-500' },
  { key: 'LOST', label: 'Lost', bar: 'bg-slate-400' },
];

const SELECT_TONE: Record<string, string> = {
  NEW: 'bg-sky-50 text-sky-700 border-sky-100',
  CONTACTED: 'bg-violet-50 text-violet-700 border-violet-100',
  QUALIFIED: 'bg-saffron-50 text-saffron-600 border-saffron-100',
  CONVERTED: 'bg-brand-50 text-brand-700 border-brand-100',
  LOST: 'bg-slate-100 text-slate-600 border-slate-200',
};

export default function Leads() {
  const [leads, setLeads] = useState<Lead[]>([]);
  const [stage, setStage] = useState('');
  const [temp, setTemp] = useState('');
  const [query, setQuery] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ name: '', phoneNumber: '', enquiry: '', notes: '' });

  const load = useCallback(() => {
    api<Lead[]>('/leads').then(setLeads).catch((e) => setError(e.message));
  }, []);
  useEffect(load, [load]);

  const counts = useMemo(() => Object.fromEntries(STAGES.map((s) => [s.key, leads.filter((l) => l.status === s.key).length])), [leads]);
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return leads.filter((l) => (!stage || l.status === stage) && (!temp || l.temperature === temp) && (!q || `${l.name ?? ''} ${l.phoneNumber ?? ''} ${l.enquiry ?? ''}`.toLowerCase().includes(q)));
  }, [leads, stage, temp, query]);
  const hotCount = useMemo(() => leads.filter((l) => l.temperature === 'HOT').length, [leads]);

  const update = async (id: string, body: Partial<Lead>) => {
    try {
      await api(`/leads/${id}`, { method: 'PUT', body });
      load();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const create = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await api('/leads', { method: 'POST', body: form });
      setForm({ name: '', phoneNumber: '', enquiry: '', notes: '' });
      setShowForm(false);
      load();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <div>
      <PageHeader
        title="Leads"
        subtitle="Captured automatically from WhatsApp, or added by your team."
        actions={
          <>
            <button className="btn-secondary" onClick={() => download('/leads/export', 'leads.csv').catch((e) => setError(e.message))}><Download className="h-4 w-4" /> Export CSV</button>
            <button className="btn-primary" onClick={() => setShowForm((v) => !v)}>{showForm ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />} {showForm ? 'Cancel' : 'Add lead'}</button>
          </>
        }
      />
      <ErrorNote message={error} />

      <div className="-mx-4 mb-6 flex snap-x gap-3 overflow-x-auto px-4 pb-1 sm:mx-0 sm:grid sm:grid-cols-3 sm:overflow-visible sm:px-0 lg:grid-cols-5">
        {STAGES.map((s) => (
          <button
            key={s.key}
            onClick={() => setStage(stage === s.key ? '' : s.key)}
            className={`card min-w-[132px] shrink-0 snap-start overflow-hidden p-4 text-left transition hover:shadow-lift sm:min-w-0 ${stage === s.key ? 'ring-2 ring-brand-500' : ''}`}
          >
            <div className="text-xs font-semibold uppercase tracking-wide text-ink-500">{s.label}</div>
            <div className="mt-1 font-display text-2xl font-bold tabular-nums">{counts[s.key] ?? 0}</div>
            <div className="mt-3 h-1 overflow-hidden rounded-full bg-slate-100">
              <div className={`h-full rounded-full ${s.bar}`} style={{ width: `${leads.length ? ((counts[s.key] ?? 0) / leads.length) * 100 : 0}%` }} />
            </div>
          </button>
        ))}
      </div>

      {showForm && (
        <form onSubmit={create} className="card mb-6 p-6">
          <h2 className="mb-4 font-semibold">New lead</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div><label className="label" htmlFor="lead-name">Name</label><input id="lead-name" className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
            <div><label className="label" htmlFor="lead-phone">Phone</label><input id="lead-phone" className="input" placeholder="91 98xxxxxxxx" value={form.phoneNumber} onChange={(e) => setForm({ ...form, phoneNumber: e.target.value })} /></div>
            <div className="sm:col-span-2"><label className="label" htmlFor="lead-enquiry">Enquiry</label><input id="lead-enquiry" className="input" value={form.enquiry} onChange={(e) => setForm({ ...form, enquiry: e.target.value })} /></div>
            <div className="sm:col-span-2"><label className="label" htmlFor="lead-notes">Notes</label><textarea id="lead-notes" className="input" rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></div>
          </div>
          <button className="btn-primary mt-5"><UserPlus className="h-4 w-4" /> Save lead</button>
        </form>
      )}

      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-3.5">
          <div className="flex w-full flex-wrap items-center gap-3 sm:w-auto">
            <div className="relative w-full max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input id="lead-search" className="input py-2 pl-9" placeholder="Search leads" value={query} onChange={(e) => setQuery(e.target.value)} />
            </div>
            <div className="flex rounded-xl bg-slate-100 p-1" role="group" aria-label="Filter by temperature">
              <button className={`tab ${temp === '' ? 'tab-active' : ''}`} onClick={() => setTemp('')}>All</button>
              {TEMPERATURES.map(({ key, label, icon: Icon }) => (
                <button key={key} className={`tab inline-flex items-center gap-1 ${temp === key ? 'tab-active' : ''}`} onClick={() => setTemp(temp === key ? '' : key)}>
                  <Icon className={`h-3.5 w-3.5 ${key === 'HOT' ? 'text-rose-600' : key === 'WARM' ? 'text-saffron-500' : 'text-sky-600'}`} />
                  {label}{key === 'HOT' && hotCount > 0 && <span className="ml-0.5 rounded-full bg-rose-600 px-1.5 text-[10px] font-bold text-white">{hotCount}</span>}
                </button>
              ))}
            </div>
          </div>
          <span className="text-xs text-ink-500 sm:text-sm">{visible.length} lead{visible.length === 1 ? '' : 's'}{stage && ` · ${STAGES.find((s) => s.key === stage)?.label}`}{temp && ` · ${TEMPERATURES.find((t) => t.key === temp)?.label}`}</span>
        </div>
        {visible.length === 0 ? (
          <EmptyState icon={UserPlus} title="No leads here yet" text="The AI saves a lead whenever a customer shows interest in buying, enrolling or booking, and marks it hot, warm or cold." />
        ) : (
          <>
          {/* Phones: one card per lead */}
          <ul className="divide-y divide-slate-100 md:hidden">
            {visible.map((l) => (
              <li key={l.id} className="space-y-3 px-4 py-4">
                <div className="flex items-start gap-3">
                  <Avatar name={l.name || l.phoneNumber} size="sm" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-semibold">{l.name || 'Unknown'}</span>
                      <span className="shrink-0 text-[11px] text-ink-500">{timeAgo(l.createdAt)}</span>
                    </div>
                    {l.phoneNumber && (
                      <a href={`tel:+${l.phoneNumber.replace(/^\+/, '')}`} className="text-xs font-medium tabular-nums text-brand-700">+{l.phoneNumber.replace(/^\+/, '')}</a>
                    )}
                    {l.enquiry && <p className="mt-1 text-sm text-ink-600">{l.enquiry}</p>}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 pl-11">
                  <select aria-label="Stage" className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold outline-none ${SELECT_TONE[l.status] ?? ''}`}
                    value={l.status} onChange={(e) => update(l.id, { status: e.target.value })}>
                    {STAGES.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
                  </select>
                  <TemperatureSelect value={l.temperature} onChange={(t) => update(l.id, { temperature: t })} />
                  {l.source === 'WHATSAPP_AI'
                    ? <span className="chip bg-brand-50 text-brand-700"><Sparkles className="h-3 w-3" /> AI</span>
                    : <span className="chip bg-slate-100 text-slate-600">Manual</span>}
                </div>
                <input aria-label="Notes" className="input ml-11 w-[calc(100%-2.75rem)] py-2 text-xs" defaultValue={l.notes ?? ''} placeholder="Add a note"
                  onBlur={(e) => e.target.value !== (l.notes ?? '') && update(l.id, { notes: e.target.value })} />
              </li>
            ))}
          </ul>
          {/* Tablets and up: table */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[920px] text-sm">
              <thead>
                <tr className="border-b border-slate-100 text-left text-xs font-semibold uppercase tracking-wide text-ink-500">
                  <th className="px-5 py-3">Lead</th>
                  <th className="px-5 py-3">Enquiry</th>
                  <th className="px-5 py-3">Temperature</th>
                  <th className="px-5 py-3">Source</th>
                  <th className="px-5 py-3">Stage</th>
                  <th className="px-5 py-3">Notes</th>
                  <th className="px-5 py-3 text-right">Added</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visible.map((l) => (
                  <tr key={l.id} className="align-middle hover:bg-slate-50/60">
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-3">
                        <Avatar name={l.name || l.phoneNumber} size="sm" />
                        <div>
                          <div className="font-semibold">{l.name || 'Unknown'}</div>
                          <div className="text-xs tabular-nums text-ink-500">{l.phoneNumber ? `+${l.phoneNumber.replace(/^\+/, '')}` : '—'}</div>
                        </div>
                      </div>
                    </td>
                    <td className="max-w-xs px-5 py-3.5 text-ink-600"><div className="line-clamp-2">{l.enquiry || '—'}</div></td>
                    <td className="px-5 py-3.5"><TemperatureSelect value={l.temperature} onChange={(t) => update(l.id, { temperature: t })} /></td>
                    <td className="px-5 py-3.5">
                      {l.source === 'WHATSAPP_AI'
                        ? <span className="chip bg-brand-50 text-brand-700"><Sparkles className="h-3 w-3" /> AI</span>
                        : <span className="chip bg-slate-100 text-slate-600">Manual</span>}
                    </td>
                    <td className="px-5 py-3.5">
                      <select
                        aria-label="Stage"
                        className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold outline-none ${SELECT_TONE[l.status] ?? ''}`}
                        value={l.status}
                        onChange={(e) => update(l.id, { status: e.target.value })}
                      >
                        {STAGES.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
                      </select>
                    </td>
                    <td className="px-5 py-3.5">
                      <input
                        aria-label="Notes"
                        className="w-44 rounded-lg border border-transparent bg-transparent px-2 py-1.5 text-xs hover:border-slate-200 focus:border-brand-400 focus:bg-white focus:outline-none"
                        defaultValue={l.notes ?? ''}
                        placeholder="Add a note"
                        onBlur={(e) => e.target.value !== (l.notes ?? '') && update(l.id, { notes: e.target.value })}
                      />
                    </td>
                    <td className="px-5 py-3.5 text-right text-xs text-ink-500">{timeAgo(l.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
        )}
      </div>
    </div>
  );
}
