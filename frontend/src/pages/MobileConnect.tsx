import { useEffect, useState } from 'react';
import { ArrowLeft, CircleCheck, Smartphone } from 'lucide-react';
import { api, type WhatsAppAccount } from '../api';
import { handoffError, useAuth } from '../auth';
import { LogoMark } from '../components/Logo';
import { ErrorNote, Spinner } from '../components/ui';
import { runEmbeddedSignup } from '../lib/embeddedSignup';
import { FacebookMark } from './WhatsApp';

// Opened by the ChatSaathi mobile app in an in-app browser: Meta's Connect with Facebook (Embedded Signup) only
// runs as a web page. The app signs the user in with a single-use link (see auth.tsx); when the number is
// connected this page sends the user back to the app through the chatsaathi:// link.
const APP_RETURN = 'chatsaathi://whatsapp';

type ConnectInfo = { embeddedSignupAvailable: boolean; appId: string; configId: string; graphApiVersion: string };
type EmbeddedSignupResponse = { account: WhatsAppAccount; registrationPin: string | null; warnings: string[] };

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-slate-50 px-4 py-8">
      <div className="mx-auto max-w-md">
        <div className="mb-6 flex items-center gap-2.5">
          <LogoMark className="h-9 w-9" />
          <span className="font-display text-lg font-bold">Chat<span className="text-brand-600">Saathi</span></span>
        </div>
        <div className="card p-6">{children}</div>
      </div>
    </div>
  );
}

function BackToApp({ label = 'Back to the ChatSaathi app', connected = false }: { label?: string; connected?: boolean }) {
  return (
    <a href={connected ? `${APP_RETURN}?connected=1` : APP_RETURN}
      className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm font-semibold text-ink-900">
      <ArrowLeft className="h-4 w-4" /> {label}
    </a>
  );
}

/** Shown when the link from the app could not sign in (expired, already used, or opened without one). */
export function MobileConnectSignedOut() {
  return (
    <Shell>
      <div className="font-display text-xl font-bold">Link expired</div>
      <p className="mt-2 text-sm text-ink-500">
        {handoffError ?? 'Open this page from the ChatSaathi app: More → WhatsApp numbers → Connect with Facebook.'}
      </p>
      <BackToApp />
    </Shell>
  );
}

export default function MobileConnect() {
  const { user } = useAuth();
  const isOwner = user?.role === 'OWNER';
  const [info, setInfo] = useState<ConnectInfo | null>(null);
  const [coexistence, setCoexistence] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ number: string; pin: string | null; warnings: string[] } | null>(null);

  useEffect(() => {
    api<ConnectInfo>('/whatsapp/connect').then(setInfo).catch((e) => setError(e.message));
  }, []);

  // Return to the app on its own once connected. Some browsers only follow app links after a tap, so the
  // button below stays as the fallback.
  useEffect(() => {
    if (!done) return;
    const t = window.setTimeout(() => { window.location.href = `${APP_RETURN}?connected=1`; }, 1500);
    return () => window.clearTimeout(t);
  }, [done]);

  const start = async () => {
    if (!info) return;
    setError(null);
    setBusy(true);
    try {
      const result = await runEmbeddedSignup({ appId: info.appId, configId: info.configId, version: info.graphApiVersion, coexistence });
      const res = await api<EmbeddedSignupResponse>('/whatsapp/embedded-signup', { method: 'POST', body: { ...result, coexistence } });
      setDone({ number: res.account.displayPhoneNumber ?? res.account.phoneNumberId, pin: res.registrationPin, warnings: res.warnings });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <Shell>
        <CircleCheck className="h-10 w-10 text-brand-600" />
        <div className="mt-3 font-display text-xl font-bold">{done.number} is connected</div>
        <p className="mt-2 text-sm text-ink-500">ChatSaathi will now answer WhatsApp messages on this number. Taking you back to the app…</p>
        {done.pin && (
          <p className="mt-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
            Two-step verification PIN for this number: <span className="font-mono font-bold">{done.pin}</span>. Save it somewhere safe.
          </p>
        )}
        {done.warnings.map((w) => <p key={w} className="mt-2 text-sm text-ink-500">{w}</p>)}
        <BackToApp label="Open the ChatSaathi app" connected />
      </Shell>
    );
  }

  return (
    <Shell>
      <div className="flex items-center gap-2 font-display text-xl font-bold"><Smartphone className="h-5 w-5 text-brand-600" /> Connect your WhatsApp number</div>
      <p className="mt-1 text-sm text-ink-500">Signed in as {user?.email} · {user?.tenantName}</p>
      <ErrorNote message={error} />
      {!info && !error && <div className="mt-6 flex items-center gap-2 text-sm text-ink-500"><Spinner /> Loading…</div>}
      {info && !isOwner && <p className="mt-5 text-sm text-ink-700">Only the business owner can connect a WhatsApp number.</p>}
      {info && isOwner && !info.embeddedSignupAvailable && (
        <p className="mt-5 text-sm text-ink-700">Connect with Facebook isn't switched on for ChatSaathi yet. Connect with IDs and a token in the app instead.</p>
      )}
      {info && isOwner && info.embeddedSignupAvailable && (
        <>
          <p className="mt-4 text-sm text-ink-700">
            Log in with the Facebook account that manages your business, choose your business and WhatsApp account, then confirm your number with the code WhatsApp sends.
          </p>
          <label className="mt-5 flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 p-4 text-sm">
            <input type="checkbox" className="mt-0.5 h-4 w-4 accent-brand-600" checked={coexistence} onChange={(e) => setCoexistence(e.target.checked)} />
            <span>
              <span className="font-semibold text-ink-900">I already use the WhatsApp Business app on this number</span>
              <span className="mt-0.5 block text-ink-500">Leave unticked for a new number.</span>
            </span>
          </label>
          <button type="button" onClick={start} disabled={busy}
            className="mt-5 inline-flex w-full items-center justify-center gap-2.5 rounded-xl bg-[#1877F2] px-5 py-3.5 text-base font-semibold text-white shadow-sm disabled:opacity-60">
            {busy ? <Spinner className="h-5 w-5" /> : <FacebookMark />}
            {busy ? 'Finishing with Meta…' : 'Continue with Facebook'}
          </button>
        </>
      )}
      <BackToApp label="Cancel and go back to the app" />
    </Shell>
  );
}
