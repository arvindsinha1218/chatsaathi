import { useState, type FormEvent } from 'react';
import { KeyRound } from 'lucide-react';
import { api } from '../api';
import { useAuth } from '../auth';
import { Avatar, ErrorNote, PageHeader, Spinner, SuccessNote } from '../components/ui';

/** Profile summary and password change for business users. */
export default function Account() {
  const { user, login } = useAuth();
  const [form, setForm] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (form.newPassword.length < 8) return setError('Choose a new password of at least 8 characters.');
    if (form.newPassword !== form.confirm) return setError('The new passwords do not match.');
    setBusy(true);
    try {
      await api('/users/me/password', { method: 'PUT', body: { currentPassword: form.currentPassword, newPassword: form.newPassword } });
      // The change signs out every session, including this one; sign straight back in with the new password.
      if (user) await login(user.email, form.newPassword);
      setForm({ currentPassword: '', newPassword: '', confirm: '' });
      setNotice('Password changed. Other devices have been signed out.');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-2xl">
      <PageHeader title="My account" subtitle="Your sign-in details." />
      <div className="card mb-6 flex items-center gap-4 p-6">
        <Avatar name={user?.name} size="lg" />
        <div className="min-w-0">
          <div className="text-lg font-semibold">{user?.name}</div>
          <div className="truncate text-sm text-ink-500">{user?.email}</div>
          <div className="mt-1 text-xs text-ink-500">{user?.tenantName} · {user?.role?.toLowerCase()}</div>
        </div>
      </div>

      <form onSubmit={submit} className="card space-y-4 p-6" autoComplete="on">
        <div className="flex items-center gap-2 font-semibold"><KeyRound className="h-4 w-4 text-brand-600" /> Change password</div>
        <ErrorNote message={error} />
        <SuccessNote message={notice} />
        <input type="email" name="username" autoComplete="username" value={user?.email ?? ''} readOnly hidden />
        <div>
          <label className="label" htmlFor="current-password">Current password</label>
          <input id="current-password" className="input" type="password" autoComplete="current-password" required
            value={form.currentPassword} onChange={(e) => setForm({ ...form, currentPassword: e.target.value })} />
          <p className="hint">If an admin reset your password, enter the temporary password you were given.</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="new-password">New password</label>
            <input id="new-password" className="input" type="password" autoComplete="new-password" minLength={8} required
              value={form.newPassword} onChange={(e) => setForm({ ...form, newPassword: e.target.value })} />
          </div>
          <div>
            <label className="label" htmlFor="confirm-password">Confirm new password</label>
            <input id="confirm-password" className="input" type="password" autoComplete="new-password" minLength={8} required
              value={form.confirm} onChange={(e) => setForm({ ...form, confirm: e.target.value })} />
          </div>
        </div>
        <button className="btn-primary" disabled={busy}>{busy ? <><Spinner /> Saving…</> : 'Change password'}</button>
      </form>
    </div>
  );
}
