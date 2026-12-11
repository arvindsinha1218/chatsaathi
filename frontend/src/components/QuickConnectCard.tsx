import { useEffect, useState, type FormEvent } from 'react';
import { MessageSquareText, Phone, Smartphone } from 'lucide-react';
import { api, type WhatsAppAccount } from '../api';
import { ErrorNote, Spinner } from './ui';

// Quick connect with OTP: the business types its number, WhatsApp sends a 6-digit code by SMS or call, and
// ChatSaathi connects the number. No Facebook login. The number is added to ChatSaathi's own WhatsApp
// Business account (see QuickConnectService on the server).

type Started = { requestId: string; phone: string; method: 'SMS' | 'VOICE'; resendAfterSeconds: number };
export type QuickConnectResult = { account: WhatsAppAccount; registrationPin: string | null; warnings: string[] };

export default function QuickConnectCard({ defaultName, onConnected }: { defaultName: string; onConnected: (r: QuickConnectResult) => void }) {
  const [form, setForm] = useState({ businessName: defaultName, countryCode: '91', phoneNumber: '', method: 'SMS' as 'SMS' | 'VOICE' });
  const [started, setStarted] = useState<Started | null>(null);
  const [code, setCode] = useState('');
  const [wait, setWait] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  useEffect(() => {
    if (wait <= 0) return;
    const t = window.setTimeout(() => setWait((w) => w - 1), 1000);
    return () => window.clearTimeout(t);
  }, [wait]);

  const sendCode = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const s = await api<Started>('/whatsapp/quick-connect/start', { method: 'POST', body: form });
      setStarted(s);
      setCode('');
      setWait(s.resendAfterSeconds);
      setInfo(s.method === 'VOICE' ? `WhatsApp is calling ${s.phone} with your code.` : `WhatsApp sent a code by SMS to ${s.phone}.`);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const resend = async (method: 'SMS' | 'VOICE') => {
    if (!started) return;
    setError(null);
    setBusy(true);
    try {
      const s = await api<Started>('/whatsapp/quick-connect/resend', { method: 'POST', body: { requestId: started.requestId, method } });
      setStarted(s);
      setWait(s.resendAfterSeconds);
      setInfo(method === 'VOICE' ? `WhatsApp is calling ${s.phone} with a new code.` : `A new code was sent by SMS to ${s.phone}.`);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const verify = async (e: FormEvent) => {
    e.preventDefault();
    if (!started) return;
    setError(null);
    setBusy(true);
    try {
      const r = await api<QuickConnectResult>('/whatsapp/quick-connect/verify', { method: 'POST', body: { requestId: started.requestId, code } });
      setStarted(null);
      setForm((f) => ({ ...f, phoneNumber: '' }));
      setInfo(null);
      onConnected(r);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card p-6">
      <div className="flex items-center gap-2 font-semibold"><Smartphone className="h-4 w-4 text-brand-600" /> Quick connect with OTP</div>
      <p className="mt-1 text-sm text-ink-500">No Facebook login. Enter your number and the code WhatsApp sends to it.</p>
      <ErrorNote message={error} />

      {!started ? (
        <form onSubmit={sendCode} className="mt-5 space-y-4" autoComplete="off">
          <div>
            <label className="label" htmlFor="qc-name">Business name shown on WhatsApp</label>
            <input id="qc-name" className="input" required minLength={3} maxLength={100} value={form.businessName}
              onChange={(e) => setForm({ ...form, businessName: e.target.value })} placeholder="e.g. Sharma Coaching Classes" />
            <p className="hint">Customers see this name. WhatsApp reviews it, so use your real business name.</p>
          </div>
          <div>
            <label className="label" htmlFor="qc-phone">WhatsApp business number</label>
            <div className="flex gap-2">
              <div className="relative w-24 shrink-0">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-slate-400">+</span>
                <input aria-label="Country code" className="input pl-6" inputMode="numeric" required maxLength={4} value={form.countryCode}
                  onChange={(e) => setForm({ ...form, countryCode: e.target.value.replace(/\D/g, '') })} />
              </div>
              <input id="qc-phone" className="input" inputMode="tel" required autoComplete="tel-national" placeholder="98765 43210" value={form.phoneNumber}
                onChange={(e) => setForm({ ...form, phoneNumber: e.target.value })} />
            </div>
            <p className="hint">This number must not be active on the WhatsApp or WhatsApp Business app. If it is, delete that WhatsApp account on the phone first.</p>
          </div>
          <fieldset>
            <legend className="label">Get the code by</legend>
            <div className="flex gap-2">
              {(['SMS', 'VOICE'] as const).map((m) => (
                <label key={m} className={`flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-semibold ${form.method === m ? 'border-brand-500 bg-brand-50 text-brand-700' : 'border-slate-200 text-ink-700'}`}>
                  <input type="radio" name="qc-method" className="sr-only" checked={form.method === m} onChange={() => setForm({ ...form, method: m })} />
                  {m === 'SMS' ? <MessageSquareText className="h-4 w-4" /> : <Phone className="h-4 w-4" />} {m === 'SMS' ? 'SMS' : 'Voice call'}
                </label>
              ))}
            </div>
          </fieldset>
          <button className="btn-primary w-full sm:w-auto" disabled={busy}>{busy ? <><Spinner /> Sending code…</> : 'Send code'}</button>
          <p className="hint">Your number is added to ChatSaathi's WhatsApp Business account, so you don't need your own Meta account.</p>
        </form>
      ) : (
        <form onSubmit={verify} className="mt-5 space-y-4" autoComplete="off">
          {info && <p className="rounded-xl bg-brand-50 p-3 text-sm text-brand-800">{info}</p>}
          <div>
            <label className="label" htmlFor="qc-code">6-digit code</label>
            <input id="qc-code" className="input max-w-[12rem] text-center font-mono text-lg tracking-[0.4em]" inputMode="numeric" autoComplete="one-time-code"
              required maxLength={7} value={code} onChange={(e) => setCode(e.target.value.replace(/[^\d]/g, '').slice(0, 6))} placeholder="••••••" autoFocus />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button className="btn-primary" disabled={busy || code.length !== 6}>{busy ? <><Spinner /> Connecting…</> : 'Verify and connect'}</button>
            <button type="button" className="btn-ghost" disabled={busy || wait > 0} onClick={() => resend('SMS')}>
              {wait > 0 ? `Resend in ${wait}s` : 'Resend SMS'}
            </button>
            <button type="button" className="btn-ghost" disabled={busy || wait > 0} onClick={() => resend('VOICE')}>Call me instead</button>
          </div>
          <button type="button" className="text-sm font-semibold text-ink-500 hover:text-ink-800" onClick={() => { setStarted(null); setError(null); setInfo(null); }}>
            Use a different number
          </button>
        </form>
      )}
    </div>
  );
}
