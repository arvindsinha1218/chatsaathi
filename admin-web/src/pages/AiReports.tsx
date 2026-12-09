import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Flag } from 'lucide-react';
import { api, formatDate } from '../api';
import { EmptyState, ErrorNote, PageHeader, Spinner } from '../components/ui';

type Report = {
  id: string; tenantId: string; businessName: string; source: 'CONVERSATION' | 'TEST_CONSOLE'; question: string | null; answer: string;
  reason: string; note: string | null; status: 'OPEN' | 'REVIEWED'; createdAt: string; reviewedAt: string | null;
};

const REASON: Record<string, string> = { OFFENSIVE: 'Offensive', HARMFUL: 'Harmful or unsafe', INACCURATE: 'Wrong information', OTHER: 'Other' };

/** AI replies that businesses reported from the apps. Review each and mark it done. */
export default function AiReports() {
  const [status, setStatus] = useState<'OPEN' | 'ALL'>('OPEN');
  const [rows, setRows] = useState<Report[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(() => {
    api<Report[]>(`/admin/ai-reports?status=${status}`).then(setRows).catch((e) => setError(e.message));
  }, [status]);
  useEffect(load, [load]);

  const review = async (id: string) => {
    setBusy(id);
    try {
      await api(`/admin/ai-reports/${id}/review`, { method: 'POST' });
      load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div>
      <PageHeader title="Reported AI replies" subtitle="Replies businesses flagged as offensive, harmful or wrong. Check the business’s knowledge base and AI settings, then mark each report reviewed." />
      <ErrorNote message={error} />
      <div className="mb-4 flex gap-2">
        {(['OPEN', 'ALL'] as const).map((s) => (
          <button key={s} onClick={() => setStatus(s)}
            className={`rounded-full px-3.5 py-1.5 text-sm font-semibold ${status === s ? 'bg-ink-900 text-white' : 'bg-white text-ink-600 ring-1 ring-slate-200 hover:bg-slate-50'}`}>
            {s === 'OPEN' ? 'Open' : 'All'}
          </button>
        ))}
      </div>
      {!rows ? <div className="py-10 text-center"><Spinner className="mx-auto h-6 w-6" /></div> : rows.length === 0 ? (
        <div className="card"><EmptyState icon={Flag} title="No reports" text={status === 'OPEN' ? 'Nothing waiting for review.' : 'No AI replies have been reported yet.'} /></div>
      ) : (
        <div className="space-y-4">
          {rows.map((r) => (
            <div key={r.id} className="card p-5">
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className="chip bg-red-50 text-red-700">{REASON[r.reason] ?? r.reason}</span>
                <Link to={`/businesses/${r.tenantId}`} className="font-semibold text-ink-900 hover:text-brand-700">{r.businessName}</Link>
                <span className="text-ink-500">· {r.source === 'CONVERSATION' ? 'WhatsApp reply' : 'Test console'} · {formatDate(r.createdAt)}</span>
                <span className="ml-auto">
                  {r.status === 'OPEN' ? (
                    <button className="btn-secondary py-1.5" onClick={() => review(r.id)} disabled={busy === r.id}>
                      {busy === r.id ? <Spinner /> : <Check className="h-4 w-4" />} Mark reviewed
                    </button>
                  ) : <span className="chip bg-slate-100 text-slate-600">Reviewed {formatDate(r.reviewedAt)}</span>}
                </span>
              </div>
              {r.question && (
                <div className="mt-4">
                  <div className="text-xs font-semibold uppercase tracking-wide text-ink-500">Customer asked</div>
                  <p className="mt-1 whitespace-pre-wrap text-sm text-ink-800">{r.question}</p>
                </div>
              )}
              <div className="mt-3">
                <div className="text-xs font-semibold uppercase tracking-wide text-ink-500">AI replied</div>
                <p className="mt-1 whitespace-pre-wrap rounded-xl bg-brand-50/60 px-3.5 py-2.5 text-sm text-ink-800">{r.answer}</p>
              </div>
              {r.note && <p className="mt-3 text-sm text-ink-600"><span className="font-semibold">Note from the business:</span> {r.note}</p>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
