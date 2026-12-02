import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth';
import { AuthShell } from '../components/AuthShell';
import { ErrorNote, Spinner } from '../components/ui';

const BUSINESS_TYPES = ['Real estate', 'Coaching institute', 'Clinic', 'Travel agency', 'Retail', 'Restaurant', 'Other'];

export default function Register() {
  const { register } = useAuth();
  const [form, setForm] = useState({ businessName: '', businessType: BUSINESS_TYPES[0], name: '', email: '', password: '' });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await register(form);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell
      title="Start your free trial"
      subtitle="14 days of the Growth plan. No card required."
      footer={<>Already have an account? <Link to="/login" className="font-semibold text-brand-700 hover:underline">Log in</Link></>}
    >
      <form onSubmit={submit} className="space-y-4">
        <ErrorNote message={error} />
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
        </div>
        <button className="btn-primary w-full py-3" disabled={busy}>{busy ? <><Spinner /> Creating your account…</> : 'Create account'}</button>
      </form>
    </AuthShell>
  );
}
