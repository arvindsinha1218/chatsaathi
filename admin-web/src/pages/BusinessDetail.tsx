import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Ban, Copy, CreditCard, KeyRound, Play, Smartphone, Unplug, Users } from 'lucide-react';
import { api, formatDate, timeAgo, type AdminTenantDetail, type AdminUserRow } from '../api';
import { auditLabel } from '../lib/auditLabels';
import { checkConnectForm } from '../lib/whatsappValidation';
import { ErrorNote, PageLoading, Spinner, StatusBadge, SuccessNote } from '../components/ui';
import { planName, subscriptionState } from './Businesses';

const inDays = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
};

export default function AdminBusinessDetail() {
  const { id } = useParams<{ id: string }>();
  const [d, setD] = useState<AdminTenantDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null); // which action is awaiting confirmation
  const [reason, setReason] = useState('');
  const [tempPassword, setTempPassword] = useState<{ email: string; password: string } | null>(null);
  const [sub, setSub] = useState({ plan: 'STANDARD', status: 'ACTIVE', periodEnd: inDays(30), note: '' });
  const [conn, setConn] = useState({ wabaId: '', phoneNumberId: '', accessToken: '' });
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(() => {
    api<AdminTenantDetail>(`/admin/tenants/${id}`).then((x) => {
      setD(x);
      if (x.summary.plan) setSub((s) => ({ ...s, plan: x.summary.plan! }));
    }).catch((e) => setError(e.message));
  }, [id]);
  useEffect(load, [load]);

  const run = async (key: string, fn: () => Promise<unknown>, success: string) => {
    setError(null);
    setNotice(null);
    setBusy(key);
    try {
      await fn();
      setNotice(success);
      setConfirm(null);
      setReason('');
      load();
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      setBusy(null);
    }
  };

  if (!d) return error ? <ErrorNote message={error} /> : <PageLoading />;
  const t = d.summary;
  const st = subscriptionState(t);
  const suspended = t.status === 'SUSPENDED';

  const setTenantStatus = (status: 'ACTIVE' | 'SUSPENDED') =>
    run('tenant', () => api(`/admin/tenants/${t.id}/status`, { method: 'PUT', body: { status, reason } }),
      status === 'SUSPENDED' ? `${t.name} is suspended. Its users are signed out and AI replies are stopped.` : `${t.name} is active again.`);

  const resetPassword = async (u: AdminUserRow) => {
    setError(null);
    setNotice(null);
    setBusy(`reset-${u.id}`);
    try {
      const r = await api<{ temporaryPassword: string }>(`/admin/users/${u.id}/reset-password`, { method: 'POST' });
      setTempPassword({ email: u.email, password: r.temporaryPassword });
      setConfirm(null);
      load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const saveSubscription = (e: FormEvent) => {
    e.preventDefault();
    run('sub', () => api(`/admin/tenants/${t.id}/subscription`, { method: 'PUT', body: { ...sub, periodEnd: sub.status === 'CANCELLED' ? null : sub.periodEnd } }),
      'Subscription updated.');
  };

  const connectNumber = async (e: FormEvent) => {
    e.preventDefault();
    const problem = checkConnectForm(conn);
    if (problem) return setError(problem);
    if (await run('connect', () => api(`/admin/tenants/${t.id}/whatsapp`, { method: 'POST', body: conn }), 'WhatsApp number connected for this business.')) {
      setConn({ wabaId: '', phoneNumberId: '', accessToken: '' });
    }
  };

  const copy = (text: string) => navigator.clipboard?.writeText(text).then(() => setNotice('Copied.')).catch(() => undefined);

  return (
    <div>
      <Link to="/businesses" className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-ink-600 hover:text-ink-900"><ArrowLeft className="h-4 w-4" /> All businesses</Link>

      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-display text-[28px] font-bold leading-tight tracking-tight">{t.name}</h1>
            <StatusBadge status={suspended ? 'SUSPENDED' : 'ACTIVE'} />
          </div>
          <p className="mt-1 text-sm text-ink-500">{t.businessType ?? 'Business'} · joined {formatDate(t.createdAt)} · last activity {t.lastActivityAt ? timeAgo(t.lastActivityAt) : 'none yet'}</p>
        </div>
        {confirm === 'tenant' ? (
          <div className="flex w-full max-w-md flex-col gap-2 rounded-xl border border-slate-200 bg-white p-3 sm:w-auto">
            <input id="tenant-reason" className="input py-2" placeholder={suspended ? 'Note (optional)' : 'Reason (e.g. payment overdue)'} value={reason} onChange={(e) => setReason(e.target.value)} />
            <div className="flex gap-2">
              {suspended
                ? <button className="btn-primary px-3 py-2" disabled={busy === 'tenant'} onClick={() => setTenantStatus('ACTIVE')}>Confirm reactivate</button>
                : <button className="btn-danger px-3 py-2" disabled={busy === 'tenant'} onClick={() => setTenantStatus('SUSPENDED')}>Confirm suspend</button>}
              <button className="btn-ghost" onClick={() => setConfirm(null)}>Cancel</button>
            </div>
          </div>
        ) : suspended ? (
          <button className="btn-primary" onClick={() => setConfirm('tenant')}><Play className="h-4 w-4" /> Reactivate business</button>
        ) : (
          <button className="btn-danger" onClick={() => setConfirm('tenant')}><Ban className="h-4 w-4" /> Suspend business</button>
        )}
      </div>

      <ErrorNote message={error} />
      <SuccessNote message={notice} />
      {tempPassword && (
        <div className="mb-5 flex flex-wrap items-center gap-4 rounded-xl border border-saffron-100 bg-saffron-50 px-4 py-3 text-sm">
          <KeyRound className="h-5 w-5 shrink-0 text-saffron-600" />
          <div className="min-w-0 flex-1">
            <div className="font-semibold">Temporary password for {tempPassword.email}: <span className="font-mono tracking-wide">{tempPassword.password}</span></div>
            <div className="text-ink-600">Share it with the user privately. They have been signed out, and can change it under My account after signing in. It is not shown again.</div>
          </div>
          <button className="btn-secondary px-3 py-2" onClick={() => copy(tempPassword.password)}><Copy className="h-4 w-4" /> Copy</button>
          <button className="btn-ghost" onClick={() => setTempPassword(null)}>Done</button>
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="min-w-0 space-y-6 xl:col-span-2">
          {/* Users */}
          <div className="card overflow-hidden">
            <div className="flex items-center gap-2 border-b border-slate-100 px-6 py-4 font-semibold"><Users className="h-4 w-4 text-ink-500" /> Users ({d.users.length})</div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[620px] text-sm">
                <tbody className="divide-y divide-slate-100">
                  {d.users.map((u) => (
                    <tr key={u.id}>
                      <td className="px-6 py-3.5">
                        <div className="font-semibold">{u.name}</div>
                        <div className="text-xs text-ink-500">{u.email}</div>
                      </td>
                      <td className="px-3 py-3.5 text-xs font-semibold text-ink-600">{u.role === 'OWNER' ? 'Owner' : u.role.toLowerCase()}</td>
                      <td className="px-3 py-3.5"><StatusBadge status={u.status} /></td>
                      <td className="px-6 py-3.5 text-right">
                        {confirm === `reset-${u.id}` ? (
                          <span className="inline-flex gap-2">
                            <button className="btn-secondary px-3 py-1.5" disabled={busy === `reset-${u.id}`} onClick={() => resetPassword(u)}>{busy === `reset-${u.id}` ? <Spinner /> : 'Confirm reset'}</button>
                            <button className="btn-ghost px-2" onClick={() => setConfirm(null)}>Cancel</button>
                          </span>
                        ) : confirm === `user-${u.id}` ? (
                          <span className="inline-flex gap-2">
                            <button className={`${u.status === 'ACTIVE' ? 'btn-danger' : 'btn-primary'} px-3 py-1.5`} disabled={busy === `user-${u.id}`}
                              onClick={() => run(`user-${u.id}`, () => api(`/admin/users/${u.id}/status`, { method: 'PUT', body: { status: u.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE' } }),
                                u.status === 'ACTIVE' ? `${u.email} is suspended and signed out.` : `${u.email} is active again.`)}>
                              {u.status === 'ACTIVE' ? 'Confirm suspend' : 'Confirm reactivate'}
                            </button>
                            <button className="btn-ghost px-2" onClick={() => setConfirm(null)}>Cancel</button>
                          </span>
                        ) : (
                          <span className="inline-flex gap-1">
                            <button className="btn-ghost px-2.5 text-xs" onClick={() => setConfirm(`reset-${u.id}`)}><KeyRound className="h-3.5 w-3.5" /> Reset password</button>
                            <button className={`btn-ghost px-2.5 text-xs ${u.status === 'ACTIVE' ? 'hover:text-red-600' : ''}`} onClick={() => setConfirm(`user-${u.id}`)}>
                              {u.status === 'ACTIVE' ? <><Ban className="h-3.5 w-3.5" /> Suspend</> : <><Play className="h-3.5 w-3.5" /> Reactivate</>}
                            </button>
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* WhatsApp */}
          <div className="card overflow-hidden">
            <div className="flex items-center gap-2 border-b border-slate-100 px-6 py-4 font-semibold"><Smartphone className="h-4 w-4 text-ink-500" /> WhatsApp numbers</div>
            {d.numbers.length === 0 ? <p className="px-6 py-5 text-sm text-ink-500">No number connected yet.</p> : (
              <ul className="divide-y divide-slate-100">
                {d.numbers.map((n) => (
                  <li key={n.id} className="flex flex-wrap items-center gap-3 px-6 py-3.5">
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold tabular-nums">{n.displayPhoneNumber ?? n.phoneNumberId}</div>
                      <div className="truncate text-xs text-ink-500">{n.onboardingMethod === 'EMBEDDED_SIGNUP' ? 'Connected with Facebook' : n.onboardingMethod === 'QUICK_CONNECT' ? 'Quick connect (OTP, ChatSaathi WABA)' : 'Connected manually'} · since {formatDate(n.createdAt)} · WABA {n.wabaId}</div>
                    </div>
                    <StatusBadge status={n.status} />
                    {n.status === 'ACTIVE' && (confirm === `num-${n.id}` ? (
                      <span className="inline-flex gap-2">
                        <button className="btn-danger px-3 py-1.5" onClick={() => run(`num-${n.id}`, () => api(`/admin/tenants/${t.id}/whatsapp/${n.id}/disconnect`, { method: 'POST' }), 'Number disconnected.')}>Confirm</button>
                        <button className="btn-ghost px-2" onClick={() => setConfirm(null)}>Cancel</button>
                      </span>
                    ) : (
                      <button className="btn-ghost px-2.5 text-xs hover:text-red-600" onClick={() => setConfirm(`num-${n.id}`)}><Unplug className="h-3.5 w-3.5" /> Disconnect</button>
                    ))}
                  </li>
                ))}
              </ul>
            )}
            <details className="group border-t border-slate-100">
              <summary className="cursor-pointer list-none px-6 py-4 text-sm font-semibold text-brand-700 hover:bg-slate-50">+ Connect a number for this business</summary>
              <form onSubmit={connectNumber} autoComplete="off" className="space-y-4 px-6 pb-6">
                <p className="text-xs text-ink-500">Use the WABA ID, phone number ID and a system-user token from the business's Meta Business Manager (they add ChatSaathi as a partner first). ChatSaathi verifies the token, subscribes to the account and stores the token encrypted.</p>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div><label className="label" htmlFor="a-waba">WhatsApp Business Account ID</label>
                    <input id="a-waba" className="input font-mono" inputMode="numeric" autoComplete="off" data-lpignore="true" data-1p-ignore="true" placeholder="e.g. 102345678901234" value={conn.wabaId} onChange={(e) => setConn({ ...conn, wabaId: e.target.value })} /></div>
                  <div><label className="label" htmlFor="a-pnid">Phone number ID</label>
                    <input id="a-pnid" className="input font-mono" inputMode="numeric" autoComplete="off" data-lpignore="true" data-1p-ignore="true" placeholder="e.g. 109876543210987" value={conn.phoneNumberId} onChange={(e) => setConn({ ...conn, phoneNumberId: e.target.value })} /></div>
                </div>
                <div><label className="label" htmlFor="a-token">System user access token</label>
                  <input id="a-token" className="input font-mono" type="password" autoComplete="new-password" data-lpignore="true" data-1p-ignore="true" placeholder="EAA…" spellCheck={false} value={conn.accessToken} onChange={(e) => setConn({ ...conn, accessToken: e.target.value })} /></div>
                <button className="btn-primary" disabled={busy === 'connect'}>{busy === 'connect' ? <><Spinner /> Checking with Meta…</> : 'Verify and connect'}</button>
              </form>
            </details>
          </div>

          {/* Activity */}
          <div className="card overflow-hidden">
            <div className="border-b border-slate-100 px-6 py-4 font-semibold">Recent activity</div>
            {d.recentActivity.length === 0 ? <p className="px-6 py-5 text-sm text-ink-500">No activity recorded.</p> : (
              <ul className="divide-y divide-slate-100">
                {d.recentActivity.map((a) => (
                  <li key={a.id} className="flex items-start justify-between gap-4 px-6 py-3 text-sm">
                    <div className="min-w-0">
                      <div className={`font-medium ${a.action.startsWith('ADMIN_') ? 'text-saffron-600' : ''}`}>{auditLabel(a.action)}</div>
                      <div className="truncate text-xs text-ink-500">{a.userEmail ?? 'system'}{a.details ? ` · ${a.details}` : ''}</div>
                    </div>
                    <span className="shrink-0 text-xs text-ink-500" title={new Date(a.createdAt).toLocaleString('en-IN')}>{timeAgo(a.createdAt)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <aside className="space-y-6">
          {/* Subscription */}
          <div className="card p-6">
            <div className="flex items-center gap-2 font-semibold"><CreditCard className="h-4 w-4 text-ink-500" /> Subscription</div>
            <div className="mt-3 flex items-center gap-2">
              <span className="font-display text-2xl font-bold">{planName(t.plan)}</span>
              <StatusBadge status={st} />
            </div>
            <p className="text-sm text-ink-500">{t.periodEnd ? `${st === 'EXPIRED' || st === 'CANCELLED' ? 'Ended' : 'Until'} ${formatDate(t.periodEnd)}` : 'No subscription'}</p>

            <form onSubmit={saveSubscription} className="mt-5 space-y-3 border-t border-slate-100 pt-5">
              <div className="text-sm font-semibold">Change plan or extend</div>
              <div className="grid grid-cols-2 gap-3">
                <div><label className="label" htmlFor="s-plan">Plan</label>
                  <select id="s-plan" className="input" value={sub.plan} onChange={(e) => setSub({ ...sub, plan: e.target.value })}>
                    <option value="STANDARD">Standard (₹99/month)</option>
                  </select></div>
                <div><label className="label" htmlFor="s-status">Status</label>
                  <select id="s-status" className="input" value={sub.status} onChange={(e) => setSub({ ...sub, status: e.target.value })}>
                    <option value="ACTIVE">Paid</option><option value="TRIAL">Trial</option><option value="CANCELLED">Cancelled</option>
                  </select></div>
              </div>
              {sub.status !== 'CANCELLED' && (
                <div><label className="label" htmlFor="s-end">Valid until</label>
                  <input id="s-end" type="date" className="input" min={inDays(1)} value={sub.periodEnd} onChange={(e) => setSub({ ...sub, periodEnd: e.target.value })} />
                  <div className="mt-2 flex gap-1.5">
                    {[[14, '+14 days'], [30, '+1 month'], [365, '+1 year']].map(([n, l]) => (
                      <button type="button" key={n} className="rounded-md bg-slate-100 px-2 py-1 text-xs font-semibold text-ink-600 hover:bg-slate-200" onClick={() => setSub({ ...sub, periodEnd: inDays(n as number) })}>{l}</button>
                    ))}
                  </div>
                </div>
              )}
              <div><label className="label" htmlFor="s-note">Note</label>
                <input id="s-note" className="input" placeholder="e.g. Paid ₹99 by UPI, ref 4821" value={sub.note} onChange={(e) => setSub({ ...sub, note: e.target.value })} /></div>
              <button className="btn-primary w-full" disabled={busy === 'sub'}>{busy === 'sub' ? <Spinner /> : 'Save subscription'}</button>
            </form>

            {d.subscriptions.length > 0 && (
              <div className="mt-5 border-t border-slate-100 pt-4">
                <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-500">History</div>
                <ul className="space-y-2 text-xs">
                  {d.subscriptions.map((s) => (
                    <li key={s.id} className="flex justify-between gap-2">
                      <span><span className="font-semibold">{s.planName}</span> · {s.status.toLowerCase()}</span>
                      <span className="text-ink-500">{formatDate(s.currentPeriodStart)} – {formatDate(s.currentPeriodEnd)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {/* Usage */}
          <div className="card p-6">
            <div className="font-semibold">This month</div>
            <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
              {[['AI replies', d.usageThisMonth.AI_REPLY], ['Messages in', d.usageThisMonth.INBOUND_MESSAGE], ['Messages out', d.usageThisMonth.OUTBOUND_MESSAGE], ['AI tokens', d.usageThisMonth.AI_TOKENS]].map(([l, v]) => (
                <div key={l as string} className="rounded-xl bg-slate-50 p-3"><dt className="text-xs text-ink-500">{l}</dt><dd className="font-display text-lg font-bold tabular-nums">{Number(v ?? 0).toLocaleString('en-IN')}</dd></div>
              ))}
            </dl>
            <div className="mt-4 text-xs text-ink-500">
              All time: {d.counts.conversations} conversations · {d.counts.messages} messages · {d.counts.leads} leads · {d.counts.knowledgeSources} knowledge sources
            </div>
          </div>

          {/* Profile */}
          <div className="card p-6 text-sm">
            <div className="font-semibold">Business profile</div>
            <dl className="mt-3 space-y-2 text-ink-600">
              <div><dt className="text-xs text-ink-500">Address</dt><dd>{d.profile.address || '—'}</dd></div>
              <div><dt className="text-xs text-ink-500">Phone</dt><dd>{d.profile.contactPhone || '—'}</dd></div>
              <div><dt className="text-xs text-ink-500">Hours</dt><dd>{d.profile.businessHours || '—'}</dd></div>
              <div><dt className="text-xs text-ink-500">Website</dt><dd className="break-all">{d.profile.website || '—'}</dd></div>
            </dl>
          </div>
        </aside>
      </div>
    </div>
  );
}
