import { useEffect, useState, type FormEvent } from 'react';
import { Lock, Save } from 'lucide-react';
import { api } from '../api';
import { useAuth } from '../auth';
import { ErrorNote, PageHeader, PageLoading, Section, SuccessNote } from '../components/ui';

type Profile = {
  name: string;
  businessType: string | null;
  description: string | null;
  address: string | null;
  contactPhone: string | null;
  website: string | null;
  businessHours: string | null;
  timezone: string;
  messageRetentionDays: number;
};

type AiSettings = {
  aiEnabled: boolean;
  customInstructions: string | null;
  handoverMessage: string | null;
  confidenceThreshold: number;
  maxHistoryMessages: number;
};

function Toggle({ id, checked, onChange, disabled }: { id: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition disabled:opacity-50 ${checked ? 'bg-brand-600' : 'bg-slate-300'}`}
    >
      <span className={`inline-block h-5 w-5 rounded-full bg-white shadow transition ${checked ? 'translate-x-[22px]' : 'translate-x-0.5'}`} />
    </button>
  );
}

export default function Settings() {
  const { user } = useAuth();
  const isOwner = user?.role === 'OWNER';
  const [profile, setProfile] = useState<Profile | null>(null);
  const [ai, setAi] = useState<AiSettings | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    api<Profile>('/business/profile').then(setProfile).catch((e) => setError(e.message));
    api<AiSettings>('/business/settings').then(setAi).catch((e) => setError(e.message));
  }, []);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await api('/business/profile', { method: 'PUT', body: profile });
      await api('/business/settings', { method: 'PUT', body: ai });
      setNotice('Settings saved.');
    } catch (err) {
      setError((err as Error).message);
    }
  };

  if (!profile || !ai) return <PageLoading />;
  const p = (k: keyof Profile) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setProfile({ ...profile, [k]: e.target.value });

  return (
    <form onSubmit={save} className="max-w-5xl">
      <PageHeader
        title="Business & AI"
        subtitle="What the assistant knows about you, and how it behaves."
        actions={isOwner ? <button className="btn-primary"><Save className="h-4 w-4" /> Save changes</button> : undefined}
      />
      <ErrorNote message={error} />
      <SuccessNote message={notice} />
      {!isOwner && (
        <div className="mb-5 flex items-center gap-2 rounded-xl bg-slate-100 px-4 py-3 text-sm text-ink-600"><Lock className="h-4 w-4" /> Only the business owner can change these settings.</div>
      )}

      <div className="card px-6 py-8 sm:px-8">
        <fieldset disabled={!isOwner}>
          <Section title="Business profile" description="Shown to the assistant with every question, so it can answer about your name, location and hours.">
            <div className="grid gap-4 sm:grid-cols-2">
              <div><label className="label" htmlFor="b-name">Business name</label><input id="b-name" className="input" required value={profile.name} onChange={p('name')} /></div>
              <div><label className="label" htmlFor="b-type">Industry</label><input id="b-type" className="input" value={profile.businessType ?? ''} onChange={p('businessType')} /></div>
              <div className="sm:col-span-2"><label className="label" htmlFor="b-desc">About the business</label><textarea id="b-desc" className="input" rows={3} value={profile.description ?? ''} onChange={p('description')} placeholder="What you offer, who you serve, what makes you different." /></div>
              <div className="sm:col-span-2"><label className="label" htmlFor="b-addr">Address</label><input id="b-addr" className="input" value={profile.address ?? ''} onChange={p('address')} /></div>
              <div><label className="label" htmlFor="b-hours">Business hours</label><input id="b-hours" className="input" value={profile.businessHours ?? ''} onChange={p('businessHours')} placeholder="Mon–Sat, 9 AM – 7 PM" /></div>
              <div><label className="label" htmlFor="b-phone">Contact phone</label><input id="b-phone" className="input" value={profile.contactPhone ?? ''} onChange={p('contactPhone')} /></div>
              <div className="sm:col-span-2"><label className="label" htmlFor="b-web">Website</label><input id="b-web" className="input" value={profile.website ?? ''} onChange={p('website')} placeholder="https://" /></div>
            </div>
          </Section>

          <Section title="AI assistant" description="Control when the assistant replies and how it hands over to your team.">
            <div className="space-y-6">
              <div className="flex items-start justify-between gap-6 rounded-xl border border-slate-200 p-4">
                <div>
                  <label htmlFor="ai-on" className="font-semibold">Automatic AI replies</label>
                  <p className="mt-0.5 text-sm text-ink-500">When off, every message waits for your team in the inbox.</p>
                </div>
                <Toggle id="ai-on" checked={ai.aiEnabled} onChange={(v) => setAi({ ...ai, aiEnabled: v })} disabled={!isOwner} />
              </div>
              <div>
                <label className="label" htmlFor="ai-instr">Extra instructions</label>
                <textarea id="ai-instr" className="input" rows={3} value={ai.customInstructions ?? ''} onChange={(e) => setAi({ ...ai, customInstructions: e.target.value })}
                  placeholder="Always ask for the customer's preferred location and budget. Reply in Hinglish if the customer does." />
                <p className="hint">These cannot override the built-in safety rules.</p>
              </div>
              <div>
                <label className="label" htmlFor="ai-hand">Handover message</label>
                <textarea id="ai-hand" className="input" rows={2} value={ai.handoverMessage ?? ''} onChange={(e) => setAi({ ...ai, handoverMessage: e.target.value })} />
                <p className="hint">Sent to the customer when the assistant passes the conversation to your team.</p>
              </div>
              <div className="grid gap-6 sm:grid-cols-2">
                <div>
                  <div className="flex items-center justify-between">
                    <label className="label mb-0" htmlFor="ai-conf">Minimum confidence</label>
                    <span className="chip bg-brand-50 text-brand-700 tabular-nums">{Math.round(ai.confidenceThreshold * 100)}%</span>
                  </div>
                  <input id="ai-conf" type="range" min={0.3} max={0.95} step={0.05} className="mt-3 w-full accent-brand-600" value={ai.confidenceThreshold} onChange={(e) => setAi({ ...ai, confidenceThreshold: Number(e.target.value) })} />
                  <div className="flex justify-between text-[11px] text-ink-500"><span>More AI replies</span><span>More handovers</span></div>
                </div>
                <div>
                  <label className="label" htmlFor="ai-hist">Previous messages the AI reads</label>
                  <input id="ai-hist" className="input" type="number" min={0} max={20} value={ai.maxHistoryMessages} onChange={(e) => setAi({ ...ai, maxHistoryMessages: Number(e.target.value) })} />
                </div>
              </div>
            </div>
          </Section>

          <Section title="Data retention" description="Messages older than this are deleted automatically every night.">
            <div className="max-w-xs">
              <label className="label" htmlFor="b-ret">Keep messages for</label>
              <div className="relative">
                <input id="b-ret" className="input pr-14" type="number" min={30} max={3650} value={profile.messageRetentionDays} onChange={(e) => setProfile({ ...profile, messageRetentionDays: Number(e.target.value) })} />
                <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-sm text-ink-500">days</span>
              </div>
            </div>
          </Section>
        </fieldset>
      </div>
    </form>
  );
}
