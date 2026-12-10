import { useEffect, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Gift } from 'lucide-react';
import { api } from '../api';
import { useAuth } from '../auth';
import { AuthShell } from '../components/AuthShell';
import { ErrorNote, Spinner } from '../components/ui';

const BUSINESS_TYPES = ['Real estate', 'Coaching institute', 'Clinic', 'Travel agency', 'Retail', 'Restaurant', 'Other'];

export default function Register() {
  const { register } = useAuth();
  const [params] = useSearchParams();
  const [form, setForm] = useState({ businessName: '', businessType: BUSINESS_TYPES[0], name: '', email: '', password: '', referralCode: (params.get('ref') ?? '').trim().toUpperCase() });
  const [referrer, setReferrer] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm({ ...form, [k]: e.target.value });

  // Show who invited them, and catch a mistyped code before they submit.
  useEffect(() => {
    const code = form.referralCode.trim();
    setReferrer(null);
    if (code.length < 6) return;
    const t = setTimeout(() => {
      api<{ businessName: string }>(`/auth/referral/${encodeURIComponent(code)}`).then((r) => setReferrer(r.businessName)).catch(() => setReferrer(''));
    }, 300);
    return () => clearTimeout(t);
  }, [form.referralCode]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await register({ ...form, referralCode: form.referralCode.trim() });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell
      title="Start your free trial"
      subtitle="14 days free, then ₹99/month. No card required."
      footer={<>Already have an account? <Link to="/login" className="font-semibold text-brand-700 hover:underline">Log in</Link></>}
    >
      <form onSubmit={submit} className="space-y-4">
        <ErrorNote message={error} />
        {referrer && (
          <div className="flex items-center gap-2.5 rounded-xl border border-saffron-100 bg-saffron-50 px-4 py-3 text-sm text-ink-800">
            <Gift className="h-4 w-4 shrink-0 text-saffron-600" /> You were invited by <span className="font-semibold">{referrer}</span>.
          </div>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="label" htmlFor="businessName">Business name</label>
            <input id="businessName" className="input" required value={form.businessName} onChange={set('businessName')} placeholder="Sharma Coaching Classes" />
          </div>
          <div className="sm:col-span-2">
            <label className="label" htmlFor="businessType">Industry</label>
            <select id="businessType" className="input" value={form.businessType} onChange={set('businessType')}>
              {BUSINESS_TYPES.map((t) => <option key={t}>{t}</option>)}
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="label" htmlFor="name">Your name</label>
            <input id="name" className="input" autoComplete="name" required value={form.name} onChange={set('name')} />
          </div>
          <div className="sm:col-span-2">
            <label className="label" htmlFor="email">Work email</label>
            <input id="email" className="input" type="email" autoComplete="email" required value={form.email} onChange={set('email')} />
          </div>
          <div className="sm:col-span-2">
            <label className="label" htmlFor="password">Password</label>
            <input id="password" className="input" type="password" autoComplete="new-password" minLength={8} required value={form.password} onChange={set('password')} />
            <p className="hint">At least 8 characters.</p>
          </div>
          <div className="sm:col-span-2">
            <label className="label" htmlFor="referralCode">Referral code <span className="font-normal text-slate-400">(optional)</span></label>
            <input id="referralCode" className="input font-mono uppercase tracking-wider" maxLength={16} value={form.referralCode}
              onChange={(e) => setForm({ ...form, referralCode: e.target.value.toUpperCase() })} placeholder="e.g. AB7K9QXZ" />
            {referrer === '' && <p className="mt-1.5 text-xs text-red-600">We could not find this code. Check it, or leave it empty.</p>}
          </div>
        </div>
        <p className="text-xs text-ink-500">By creating an account you agree to our <Link to="/privacy" className="font-semibold text-brand-700 hover:underline">Privacy Policy</Link>.</p>
        <button className="btn-primary w-full py-3" disabled={busy}>{busy ? <><Spinner /> Creating your accountâ€¦</> : 'Create account'}</button>
      </form>
    </AuthShell>
  );
}
