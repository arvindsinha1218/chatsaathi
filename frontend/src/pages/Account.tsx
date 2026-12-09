import { useState, type FormEvent } from 'react';
import { KeyRound, Trash2 } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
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

      <DeleteAccountCard />
    </div>
  );
}

/** Self-service deletion (Google Play / DPDP). The owner deletes the whole business; others only their login. */
function DeleteAccountCard() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const owner = user?.role === 'OWNER';
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (confirm.trim().toUpperCase() !== 'DELETE') return setError('Type DELETE to confirm.');
    setBusy(true);
    try {
      await api('/account/delete', { method: 'POST', body: { password } });
      await logout();
      navigate('/?deleted=1', { replace: true });
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  return (
    <div className="card mt-6 border-red-200 p-6">
      <div className="flex items-center gap-2 font-semibold text-red-700"><Trash2 className="h-4 w-4" /> Delete account</div>
      <p className="mt-2 text-sm text-ink-600">
        {owner
          ? <>This permanently deletes <strong>{user?.tenantName}</strong> and everything in it: conversations, customer contacts, leads, the knowledge base and its files, the WhatsApp connection, settings and every team login. This cannot be undone.</>
          : <>This permanently deletes your login. The business and its data stay with the owner.</>}
        {' '}<Link to="/delete-account" className="font-semibold text-brand-700 hover:underline">What gets deleted</Link>
      </p>
      {!open ? (
        <button type="button" className="btn-danger mt-4" onClick={() => setOpen(true)}>Delete my account…</button>
      ) : (
        <form onSubmit={submit} className="mt-4 space-y-4">
          <ErrorNote message={error} />
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="delete-confirm">Type DELETE to confirm</label>
              <input id="delete-confirm" className="input" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="off" />
            </div>
            <div>
              <label className="label" htmlFor="delete-password">Your password</label>
              <input id="delete-password" className="input" type="password" autoComplete="current-password" required
                value={password} onChange={(e) => setPassword(e.target.value)} />
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button className="inline-flex items-center justify-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50" disabled={busy}>
              {busy ? <><Spinner /> Deleting…</> : owner ? 'Delete business permanently' : 'Delete my login permanently'}
            </button>
            <button type="button" className="btn-secondary" onClick={() => { setOpen(false); setError(null); }}>Cancel</button>
          </div>
        </form>
      )}
    </div>
  );
}
