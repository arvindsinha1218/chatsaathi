import { useState, type FormEvent } from 'react';
import { ShieldCheck } from 'lucide-react';
import { useAuth } from '../auth';
import { Logo } from '../components/Logo';
import { ErrorNote, Spinner } from '../components/ui';

export default function Login() {
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await login(email, password);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-ink-950 px-4">
      <div className="pointer-events-none absolute -right-32 -top-32 h-96 w-96 rounded-full bg-saffron-500/15 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-32 -left-24 h-96 w-96 rounded-full bg-brand-600/20 blur-3xl" />
      <div className="relative w-full max-w-[400px]">
        <div className="mb-6 flex flex-col items-center text-center">
          <Logo dark />
          <span className="chip mt-4 border border-saffron-400/30 bg-saffron-400/10 text-saffron-300"><ShieldCheck className="h-3.5 w-3.5" /> Admin panel</span>
        </div>
        <form onSubmit={submit} className="card space-y-5 p-7">
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight">Sign in</h1>
            <p className="mt-1 text-sm text-ink-500">For the ChatSaathi team only.</p>
          </div>
          <ErrorNote message={error} />
          <div>
            <label className="label" htmlFor="email">Email</label>
            <input id="email" className="input" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div>
            <label className="label" htmlFor="password">Password</label>
            <input id="password" className="input" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
          </div>
          <button className="btn-primary w-full py-3" disabled={busy}>{busy ? <><Spinner /> Signing in…</> : 'Sign in'}</button>
        </form>
        <p className="mt-5 text-center text-xs text-slate-500">Business owners sign in at the ChatSaathi app, not here.</p>
      </div>
    </div>
  );
}
