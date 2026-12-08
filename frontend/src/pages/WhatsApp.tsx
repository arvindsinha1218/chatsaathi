import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { BadgeCheck, Copy, KeyRound, Link2, ShieldCheck, Smartphone, Unplug } from 'lucide-react';
import { api, type WhatsAppAccount } from '../api';
import { EmptyState, ErrorNote, PageHeader, Spinner, StatusBadge, SuccessNote } from '../components/ui';

type ConnectInfo = { mode: string; embeddedSignupAvailable: boolean; webhookUrl: string; steps: string[] };

/** Catches the usual mistakes (browser autofill, phone number instead of its ID) before anything is sent to Meta. */
function checkForm(f: { wabaId: string; phoneNumberId: string; accessToken: string }): string | null {
  const ids: [string, string][] = [['WhatsApp Business Account ID', f.wabaId.trim()], ['Phone number ID', f.phoneNumberId.trim()]];
  for (const [label, v] of ids) {
    if (v.includes('@')) return `${label} contains an email address. Your browser may have autofilled it. Copy the numeric ID from WhatsApp Manager instead.`;
    if (!/^\d{12,20}$/.test(v)) return `${label} should be a numeric ID of 12 to 20 digits from WhatsApp Manager${label === 'Phone number ID' ? ', not the phone number itself' : ''}.`;
  }
  const t = f.accessToken.trim();
  if (t.length < 50 || /\s/.test(t)) return 'The access token looks too short. Meta system user tokens start with "EAA" and are usually more than 150 characters. Check your browser did not autofill a password here.';
  return null;
}

export default function WhatsApp() {
  const [info, setInfo] = useState<ConnectInfo | null>(null);
  const [accounts, setAccounts] = useState<WhatsAppAccount[]>([]);
  const [form, setForm] = useState({ wabaId: '', phoneNumberId: '', accessToken: '' });
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmId, setConfirmId] = useState<string | null>(null);

  const load = useCallback(() => {
    api<WhatsAppAccount[]>('/whatsapp/accounts').then(setAccounts).catch((e) => setError(e.message));
  }, []);

  useEffect(() => {
    api<ConnectInfo>('/whatsapp/connect').then(setInfo).catch((e) => setError(e.message));
    load();
  }, [load]);

  const connect = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    const problem = checkForm(form);
    if (problem) {
      setError(problem);
      return;
    }
    setBusy(true);
    try {
      const acc = await api<WhatsAppAccount>('/whatsapp/accounts', { method: 'POST', body: form });
      setNotice(`Connected ${acc.displayPhoneNumber ?? acc.phoneNumberId}.`);
      setForm({ wabaId: '', phoneNumberId: '', accessToken: '' });
      load();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const disconnect = async (id: string) => {
    setConfirmId(null);
    try {
      await api('/whatsapp/disconnect', { method: 'POST', body: { accountId: id } });
      setNotice('Number disconnected. The stored token was discarded.');
      load();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const copy = (text: string) => navigator.clipboard?.writeText(text).then(() => setNotice('Webhook URL copied.')).catch(() => undefined);
  const active = accounts.filter((a) => a.status === 'ACTIVE');

  return (
    <div className="max-w-5xl">
      <PageHeader title="WhatsApp" subtitle="Connect your number through Meta’s official WhatsApp Business Platform." />
      <ErrorNote message={error} />
      <SuccessNote message={notice} />

      <div className={`mb-6 flex flex-wrap items-center gap-5 rounded-2xl p-6 ${active.length ? 'bg-gradient-to-br from-brand-600 to-brand-800 text-white' : 'border border-dashed border-slate-300 bg-white'}`}>
        <span className={`inline-flex h-14 w-14 items-center justify-center rounded-2xl ${active.length ? 'bg-white/15' : 'bg-brand-50 text-brand-600'}`}>
          <Smartphone className="h-7 w-7" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="font-display text-xl font-bold">{active.length ? 'Your assistant is live on WhatsApp' : 'No number connected yet'}</div>
          <p className={`mt-1 text-sm ${active.length ? 'text-brand-100' : 'text-ink-500'}`}>
            {active.length ? `${active.length} active number${active.length > 1 ? 's' : ''}. Incoming messages are answered automatically.` : 'Connect a WhatsApp Business number below to start answering customers.'}
          </p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-6">
          <div className="card overflow-hidden">
            <div className="border-b border-slate-100 px-6 py-4 font-semibold">Connected numbers</div>
            {accounts.length === 0 ? (
              <EmptyState icon={Smartphone} title="No numbers yet" text="Numbers you connect appear here with their status." />
            ) : (
              <ul className="divide-y divide-slate-100">
                {accounts.map((a) => (
                  <li key={a.id} className="flex flex-wrap items-center gap-4 px-6 py-4">
                    <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-brand-50 text-brand-600"><Smartphone className="h-5 w-5" /></span>
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold tabular-nums">{a.displayPhoneNumber ?? a.phoneNumberId}</div>
                      <div className="truncate text-xs text-ink-500">Phone number ID {a.phoneNumberId} · WABA {a.wabaId}</div>
                    </div>
                    <StatusBadge status={a.status} />
                    {a.status === 'ACTIVE' && (confirmId === a.id ? (
                      <span className="flex gap-2">
                        <button className="btn-danger px-3 py-2" onClick={() => disconnect(a.id)}>Confirm disconnect</button>
                        <button className="btn-ghost" onClick={() => setConfirmId(null)}>Cancel</button>
                      </span>
                    ) : (
                      <button className="btn-ghost text-red-600 hover:bg-red-50 hover:text-red-700" onClick={() => setConfirmId(a.id)}><Unplug className="h-4 w-4" /> Disconnect</button>
                    ))}
                  </li>
                ))}
              </ul>
            )}
          </div>

          <form onSubmit={connect} className="card p-6" autoComplete="off">
            <div className="flex items-center gap-2 font-semibold"><Link2 className="h-4 w-4 text-brand-600" /> Connect a number</div>
            <p className="mt-1 text-sm text-ink-500">Enter the details from Meta Business Manager. We check them with Meta before saving.</p>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="waba">WhatsApp Business Account ID</label>
                <input id="waba" name="whatsapp_business_account_id" className="input font-mono" required inputMode="numeric" autoComplete="off"
                  data-lpignore="true" data-1p-ignore="true" placeholder="e.g. 102345678901234"
                  value={form.wabaId} onChange={(e) => setForm({ ...form, wabaId: e.target.value })} />
                <p className="hint">Numeric ID shown in WhatsApp Manager → Account tools.</p>
              </div>
              <div>
                <label className="label" htmlFor="pnid">Phone number ID</label>
                <input id="pnid" name="whatsapp_phone_number_id" className="input font-mono" required inputMode="numeric" autoComplete="off"
                  data-lpignore="true" data-1p-ignore="true" placeholder="e.g. 109876543210987"
                  value={form.phoneNumberId} onChange={(e) => setForm({ ...form, phoneNumberId: e.target.value })} />
                <p className="hint">Meta's ID for the number (API Setup page), not the phone number.</p>
              </div>
              <div className="sm:col-span-2">
                <label className="label" htmlFor="token">System user access token</label>
                <div className="relative">
                  <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  {/* new-password stops browsers filling in a saved login password here */}
                  <input id="token" name="whatsapp_system_user_token" className="input pl-9 font-mono" type="password" autoComplete="new-password"
                    data-lpignore="true" data-1p-ignore="true" placeholder="EAA…" required spellCheck={false}
                    value={form.accessToken} onChange={(e) => setForm({ ...form, accessToken: e.target.value })} />
                </div>
                <p className="hint flex items-center gap-1"><ShieldCheck className="h-3.5 w-3.5 text-brand-600" /> Encrypted before it is stored. Never shown again or sent back to the browser.</p>
              </div>
            </div>
            <button className="btn-primary mt-5" disabled={busy}>{busy ? <><Spinner /> Checking with Meta…</> : 'Verify and connect'}</button>
          </form>
        </div>

        <aside className="space-y-6">
          <div className="card p-6">
            <div className="flex items-center gap-2 font-semibold"><BadgeCheck className="h-4 w-4 text-brand-600" /> Pilot onboarding</div>
            {info && (
              <ol className="mt-4 space-y-4">
                {info.steps.map((s, i) => (
                  <li key={s} className="flex gap-3 text-sm text-ink-600">
                    <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-50 text-xs font-bold text-brand-700">{i + 1}</span>
                    <span>{s}</span>
                  </li>
                ))}
              </ol>
            )}
            <p className="mt-5 rounded-xl bg-slate-50 p-3 text-xs text-ink-500">Self-service sign-up through Meta Embedded Signup becomes available once ChatSaathi is approved as a Meta Tech Provider.</p>
          </div>
          {info && (
            <div className="card p-6">
              <div className="text-sm font-semibold">Webhook URL</div>
              <p className="mt-1 text-xs text-ink-500">Configured once in the ChatSaathi Meta app.</p>
              <div className="mt-3 flex items-center gap-2 rounded-xl bg-slate-50 p-2.5">
                <code className="min-w-0 flex-1 truncate text-xs">{info.webhookUrl}</code>
                <button type="button" className="rounded-lg p-1.5 text-ink-500 hover:bg-white hover:text-ink-900" onClick={() => copy(info.webhookUrl)} aria-label="Copy webhook URL"><Copy className="h-4 w-4" /></button>
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
