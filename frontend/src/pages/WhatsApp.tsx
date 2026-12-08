import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { BadgeCheck, ChevronDown, Copy, KeyRound, Link2, ShieldCheck, Smartphone, Unplug, Wrench } from 'lucide-react';
import { api, type WhatsAppAccount } from '../api';
import { useAuth } from '../auth';
import { EmptyState, ErrorNote, PageHeader, Spinner, StatusBadge, SuccessNote } from '../components/ui';
import { runEmbeddedSignup } from '../lib/embeddedSignup';

type ConnectInfo = {
  mode: string;
  embeddedSignupAvailable: boolean;
  appId: string;
  configId: string;
  graphApiVersion: string;
  webhookUrl: string;
  steps: string[];
};

type EmbeddedSignupResponse = { account: WhatsAppAccount; registrationPin: string | null; warnings: string[] };

const SELF_SERVICE_STEPS = [
  'Click Connect with Facebook and log in with the Facebook account that manages your business.',
  'Choose your business, or create one, and create or pick a WhatsApp Business account.',
  'Enter your business phone number and confirm it with the code WhatsApp sends to it.',
  'Done. ChatSaathi starts answering messages on that number.',
];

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

function FacebookMark() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
      <path fill="currentColor" d="M24 12.07C24 5.4 18.63 0 12 0S0 5.4 0 12.07C0 18.1 4.39 23.1 10.13 24v-8.44H7.08v-3.49h3.05V9.41c0-3.02 1.79-4.69 4.53-4.69 1.31 0 2.68.23 2.68.23v2.97h-1.51c-1.49 0-1.96.93-1.96 1.89v2.26h3.33l-.53 3.49h-2.8V24C19.61 23.1 24 18.1 24 12.07z" />
    </svg>
  );
}

export default function WhatsApp() {
  const { user } = useAuth();
  const isOwner = user?.role === 'OWNER';
  const [info, setInfo] = useState<ConnectInfo | null>(null);
  const [accounts, setAccounts] = useState<WhatsAppAccount[]>([]);
  const [form, setForm] = useState({ wabaId: '', phoneNumberId: '', accessToken: '' });
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [signupBusy, setSignupBusy] = useState(false);
  const [coexistence, setCoexistence] = useState(false);
  const [pin, setPin] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);

  const load = useCallback(() => {
    api<WhatsAppAccount[]>('/whatsapp/accounts').then(setAccounts).catch((e) => setError(e.message));
  }, []);

  useEffect(() => {
    api<ConnectInfo>('/whatsapp/connect').then(setInfo).catch((e) => setError(e.message));
    load();
  }, [load]);

  const startSignup = async () => {
    if (!info) return;
    setError(null);
    setNotice(null);
    setPin(null);
    setSignupBusy(true);
    try {
      const result = await runEmbeddedSignup({ appId: info.appId, configId: info.configId, version: info.graphApiVersion, coexistence });
      const res = await api<EmbeddedSignupResponse>('/whatsapp/embedded-signup', { method: 'POST', body: { ...result, coexistence } });
      const number = res.account.displayPhoneNumber ?? res.account.phoneNumberId;
      setNotice([`Connected ${number}. ChatSaathi will now answer messages on this number.`, ...res.warnings].join(' '));
      setPin(res.registrationPin);
      load();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSignupBusy(false);
    }
  };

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

  const copy = (text: string, what: string) => navigator.clipboard?.writeText(text).then(() => setNotice(`${what} copied.`)).catch(() => undefined);
  const active = accounts.filter((a) => a.status === 'ACTIVE');
  const selfService = !!info?.embeddedSignupAvailable;

  const manualForm = (
    <form onSubmit={connect} autoComplete="off">
      <p className="text-sm text-ink-500">Enter the details from Meta Business Manager. We check them with Meta before saving.</p>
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
  );

  return (
    <div className="max-w-5xl">
      <PageHeader title="WhatsApp" subtitle="Connect your number through Meta’s official WhatsApp Business Platform." />
      <ErrorNote message={error} />
      <SuccessNote message={notice} />

      {pin && (
        <div className="mb-5 flex flex-wrap items-center gap-4 rounded-xl border border-saffron-100 bg-saffron-50 px-4 py-3 text-sm">
          <ShieldCheck className="h-5 w-5 shrink-0 text-saffron-600" />
          <div className="min-w-0 flex-1">
            <div className="font-semibold text-ink-900">Two-step verification PIN: <span className="font-mono tracking-widest">{pin}</span></div>
            <div className="text-ink-600">ChatSaathi set this PIN when registering your number. Save it somewhere safe: you need it if you ever move the number to another provider. It is not shown again.</div>
          </div>
          <button type="button" className="btn-secondary px-3 py-2" onClick={() => copy(pin, 'PIN')}><Copy className="h-4 w-4" /> Copy</button>
        </div>
      )}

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
          {selfService && isOwner && (
            <div className="card p-6">
              <div className="flex items-center gap-2 font-semibold"><Link2 className="h-4 w-4 text-brand-600" /> Connect your WhatsApp number</div>
              <p className="mt-1 text-sm text-ink-500">Takes about 3 minutes. You log in with Facebook in a secure Meta window; no developer account or tokens needed.</p>
              <label className="mt-5 flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 p-4 text-sm">
                <input id="coexistence" type="checkbox" className="mt-0.5 h-4 w-4 accent-brand-600" checked={coexistence} onChange={(e) => setCoexistence(e.target.checked)} />
                <span>
                  <span className="font-semibold text-ink-900">I already use the WhatsApp Business app on this number</span>
                  <span className="mt-0.5 block text-ink-500">Keep using the app on your phone while ChatSaathi answers too. Leave unticked for a new number.</span>
                </span>
              </label>
              <button type="button" onClick={startSignup} disabled={signupBusy}
                className="mt-5 inline-flex items-center gap-2.5 rounded-xl bg-[#1877F2] px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-[#166FE5] disabled:opacity-60">
                {signupBusy ? <Spinner className="h-5 w-5" /> : <FacebookMark />}
                {signupBusy ? 'Finishing in the Meta window…' : 'Connect with Facebook'}
              </button>
              <p className="hint mt-3">If no window opens, allow pop-ups for this site.</p>
            </div>
          )}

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
                      <div className="truncate text-xs text-ink-500">
                        {a.onboardingMethod === 'EMBEDDED_SIGNUP' ? 'Connected with Facebook' : 'Connected manually'} · Phone number ID {a.phoneNumberId}
                      </div>
                    </div>
                    <StatusBadge status={a.status} />
                    {isOwner && a.status === 'ACTIVE' && (confirmId === a.id ? (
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

          {isOwner && (selfService ? (
            <details className="card group p-6">
              <summary className="flex cursor-pointer list-none items-center gap-2 font-semibold">
                <Wrench className="h-4 w-4 text-ink-500" /> Advanced: connect with IDs and a token
                <ChevronDown className="ml-auto h-4 w-4 text-ink-500 transition group-open:rotate-180" />
              </summary>
              <div className="mt-4">{manualForm}</div>
            </details>
          ) : (
            <div className="card p-6">
              <div className="mb-1 flex items-center gap-2 font-semibold"><Link2 className="h-4 w-4 text-brand-600" /> Connect a number</div>
              {manualForm}
            </div>
          ))}
        </div>

        <aside className="space-y-6">
          <div className="card p-6">
            <div className="flex items-center gap-2 font-semibold"><BadgeCheck className="h-4 w-4 text-brand-600" /> {selfService ? 'How it works' : 'Pilot onboarding'}</div>
            <ol className="mt-4 space-y-4">
              {(selfService ? SELF_SERVICE_STEPS : info?.steps ?? []).map((s, i) => (
                <li key={s} className="flex gap-3 text-sm text-ink-600">
                  <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-50 text-xs font-bold text-brand-700">{i + 1}</span>
                  <span>{s}</span>
                </li>
              ))}
            </ol>
            {!selfService && (
              <p className="mt-5 rounded-xl bg-slate-50 p-3 text-xs text-ink-500">
                One-click Connect with Facebook appears here once ChatSaathi's Meta app is approved. Until then, our team can connect your number for you.
              </p>
            )}
          </div>
          {info && (
            <div className="card p-6">
              <div className="text-sm font-semibold">Webhook URL</div>
              <p className="mt-1 text-xs text-ink-500">Configured once in the ChatSaathi Meta app.</p>
              <div className="mt-3 flex items-center gap-2 rounded-xl bg-slate-50 p-2.5">
                <code className="min-w-0 flex-1 truncate text-xs">{info.webhookUrl}</code>
                <button type="button" className="rounded-lg p-1.5 text-ink-500 hover:bg-white hover:text-ink-900" onClick={() => copy(info.webhookUrl, 'Webhook URL')} aria-label="Copy webhook URL"><Copy className="h-4 w-4" /></button>
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
