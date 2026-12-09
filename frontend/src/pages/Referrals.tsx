import { useEffect, useState } from 'react';
import { Check, Copy, Gift, MessageCircle, Share2, Smartphone, UserPlus, Users } from 'lucide-react';
import { api, referralLink, type ReferralSummary, type ReferredBusiness } from '../api';
import { EmptyState, ErrorNote, PageHeader, PageLoading } from '../components/ui';

const STATUS: Record<ReferredBusiness['status'], { label: string; cls: string }> = {
  SIGNED_UP: { label: 'Signed up, WhatsApp not connected yet', cls: 'bg-amber-50 text-amber-700' },
  REWARDED: { label: 'Reward earned', cls: 'bg-brand-50 text-brand-700' },
  LIMIT_REACHED: { label: 'Connected (reward limit reached)', cls: 'bg-slate-100 text-slate-600' },
};

export default function Referrals() {
  const [data, setData] = useState<ReferralSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    api<ReferralSummary>('/referrals').then(setData).catch((e) => setError(e.message));
  }, []);

  if (!data) return error ? <ErrorNote message={error} /> : <PageLoading />;

  const link = referralLink(data.code);
  const message = `I use ChatSaathi to answer customer enquiries on WhatsApp automatically. Start your free trial with my link: ${link}`;
  const left = Math.max(0, data.maxRewards - data.successful);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError('Could not copy. Select the link and copy it yourself.');
    }
  };
  const share = () => navigator.share?.({ title: 'ChatSaathi', text: message, url: link }).catch(() => undefined);

  return (
    <div>
      <PageHeader title="Refer & earn" subtitle={`Invite other businesses. Get ${data.rewardDays} extra days for each one that connects WhatsApp.`} />
      <ErrorNote message={error} />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <div className="relative overflow-hidden rounded-2xl bg-ink-950 p-6 text-white">
          <div className="absolute -right-10 -top-10 h-40 w-40 rounded-full bg-brand-600/30 blur-2xl" />
          <div className="relative">
            <div className="flex items-center gap-2 text-sm font-semibold text-saffron-300"><Gift className="h-4 w-4" /> Your referral link</div>
            <div className="mt-4 flex flex-col gap-2 sm:flex-row">
              <input readOnly value={link} onFocus={(e) => e.target.select()} aria-label="Referral link"
                className="min-w-0 flex-1 rounded-xl border border-white/10 bg-white/5 px-3.5 py-2.5 text-sm text-white outline-none" />
              <button onClick={copy} className="inline-flex items-center justify-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-ink-900 hover:bg-brand-50">
                {copied ? <><Check className="h-4 w-4" /> Copied</> : <><Copy className="h-4 w-4" /> Copy link</>}
              </button>
            </div>
            <div className="mt-3 text-sm text-slate-400">Referral code: <span className="font-mono font-semibold tracking-wider text-white">{data.code}</span></div>
            <div className="mt-5 flex flex-wrap gap-2">
              <a href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noreferrer"
                className="inline-flex items-center gap-2 rounded-xl bg-[#25D366] px-4 py-2.5 text-sm font-bold text-ink-950 hover:brightness-95">
                <MessageCircle className="h-4 w-4" /> Share on WhatsApp
              </a>
              {typeof navigator.share === 'function' && (
                <button onClick={share} className="inline-flex items-center gap-2 rounded-xl border border-white/15 px-4 py-2.5 text-sm font-semibold text-white hover:bg-white/5">
                  <Share2 className="h-4 w-4" /> More options
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="card p-6">
          <div className="text-sm font-semibold text-ink-700">Rewards earned</div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-display text-4xl font-bold text-ink-900">{data.successful}</span>
            <span className="text-sm text-ink-500">of {data.maxRewards} referrals</span>
          </div>
          <div className="mt-3 flex gap-1.5" aria-hidden>
            {Array.from({ length: data.maxRewards }, (_, i) => (
              <div key={i} className={`h-2 flex-1 rounded-full ${i < data.successful ? 'bg-brand-600' : 'bg-slate-100'}`} />
            ))}
          </div>
          <dl className="mt-5 grid grid-cols-2 gap-4 text-sm">
            <div><dt className="text-ink-500">Extra days earned</dt><dd className="mt-0.5 text-lg font-bold text-ink-900">{data.daysEarned}</dd></div>
            <div><dt className="text-ink-500">Waiting to connect</dt><dd className="mt-0.5 text-lg font-bold text-ink-900">{data.pending}</dd></div>
          </dl>
          <p className="mt-5 rounded-xl bg-slate-50 px-3.5 py-3 text-xs text-ink-600">
            {data.limitReached
              ? `You have earned the maximum ${data.maxRewards} rewards. Thank you for spreading the word! Friends can still use your link.`
              : `${left} more reward${left === 1 ? '' : 's'} available.`}
          </p>
        </div>
      </div>

      <div className="mt-6 card p-6">
        <h2 className="font-display text-lg font-bold text-ink-900">How it works</h2>
        <ol className="mt-4 grid gap-4 sm:grid-cols-3">
          {[
            { icon: Share2, title: 'Share your link', text: 'Send it to business owners you know.' },
            { icon: UserPlus, title: 'They sign up', text: 'They start a free trial using your link or code.' },
            { icon: Smartphone, title: 'They connect WhatsApp', text: `You get ${data.rewardDays} extra days, up to ${data.maxRewards} times.` },
          ].map(({ icon: Icon, title, text }, i) => (
            <li key={title} className="flex gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700"><Icon className="h-4 w-4" /></div>
              <div><div className="text-sm font-semibold text-ink-900">{i + 1}. {title}</div><div className="text-sm text-ink-500">{text}</div></div>
            </li>
          ))}
        </ol>
        <p className="mt-4 text-xs text-ink-500">Extra days are added to your current free trial or plan. If your trial has ended, they start from the day you earn them.</p>
      </div>

      <div className="mt-6 card">
        <div className="border-b border-slate-100 px-6 py-4 font-display text-lg font-bold text-ink-900">Businesses you referred</div>
        {data.referrals.length === 0 ? (
          <EmptyState icon={Users} title="No referrals yet" text="When someone signs up with your link, they appear here." />
        ) : (
          <ul className="divide-y divide-slate-100">
            {data.referrals.map((r, i) => (
              <li key={i} className="flex flex-wrap items-center justify-between gap-3 px-6 py-4">
                <div>
                  <div className="text-sm font-semibold text-ink-900">{r.businessName}</div>
                  <div className="text-xs text-ink-500">Joined {new Date(r.joinedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</div>
                </div>
                <div className="flex items-center gap-3">
                  {r.rewardDays > 0 && <span className="text-sm font-bold text-brand-700">+{r.rewardDays} days</span>}
                  <span className={`chip ${STATUS[r.status].cls}`}>{STATUS[r.status].label}</span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
