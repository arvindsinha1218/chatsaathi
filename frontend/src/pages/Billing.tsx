import { useEffect, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Bot, Check, Cpu, Loader2, ShieldCheck, Sparkles } from 'lucide-react';
import { api, rupees, type PaymentRecord, type Plan, type Subscription, type Usage } from '../api';
import { useAuth } from '../auth';
import { payWithRazorpay, type Checkout } from '../lib/razorpay';
import { ErrorNote, PageHeader, StatusBadge, SuccessNote } from '../components/ui';

export default function Billing() {
  const [plans, setPlans] = useState<Plan[]>([]);
  const [sub, setSub] = useState<Subscription | null>(null);
  const [usage, setUsage] = useState<Usage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [history, setHistory] = useState<PaymentRecord[]>([]);
  const [paying, setPaying] = useState(false);
  const { user } = useAuth();
  const isOwner = user?.role === 'OWNER';

  const loadHistory = () => api<PaymentRecord[]>('/billing/payments').then(setHistory).catch(() => {});

  useEffect(() => {
    api<Plan[]>('/billing/plans').then(setPlans).catch((e) => setError(e.message));
    api<Subscription>('/billing/subscription').then(setSub).catch((e) => setError(e.message));
    api<Usage>('/usage/summary').then(setUsage).catch((e) => setError(e.message));
    loadHistory();
  }, []);

  const pay = async (code: string) => {
    setError(null);
    setNotice(null);
    setPaying(true);
    try {
      const checkout = await api<Checkout>('/billing/checkout', { method: 'POST', body: { plan: code } });
      const result = await payWithRazorpay(checkout);
      if (!result) return; // closed without paying
      const updated = await api<Subscription>('/billing/verify', {
        method: 'POST',
        body: { orderId: result.razorpay_order_id, paymentId: result.razorpay_payment_id, signature: result.razorpay_signature },
      });
      setSub(updated);
      setNotice(`Payment received. Your plan is active until ${fmtDate(updated.currentPeriodEnd)}.`);
      loadHistory();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setPaying(false);
    }
  };

  const pct = usage && usage.aiRepliesLimit > 0 ? Math.min(100, Math.round((100 * usage.aiRepliesUsed) / usage.aiRepliesLimit)) : 0;
  const daysLeft = sub ? Math.max(0, Math.ceil((new Date(sub.currentPeriodEnd).getTime() - Date.now()) / 86_400_000)) : 0;
  const month = usage ? new Date(usage.period + '-01').toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }) : '';

  return (
    <div>
      <PageHeader title="Usage & Billing" subtitle="Your plan and this month’s usage." />
      <ErrorNote message={error} />
      <SuccessNote message={notice} />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <div className="relative overflow-hidden rounded-2xl bg-ink-950 p-6 text-white">
          <div className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-brand-500/25 blur-2xl" />
          <div className="relative">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">Current plan</div>
            {sub && (
              <>
                <div className="mt-2 flex items-center gap-3">
                  <span className="font-display text-3xl font-bold">{sub.planName}</span>
                  <StatusBadge status={sub.status} />
                </div>
                <p className="mt-2 text-sm text-slate-300">
                  {sub.status === 'TRIAL' ? 'Trial ends' : sub.status === 'ACTIVE' ? 'Paid until' : 'Ended'} on {new Date(sub.currentPeriodEnd).toLocaleDateString('en-IN', { dateStyle: 'long' })}
                  {sub.usable && ` · ${daysLeft} day${daysLeft === 1 ? '' : 's'} left`}
                </p>
                {!sub.usable && <p className="mt-3 rounded-lg bg-saffron-500/15 p-3 text-sm text-saffron-300">Your subscription has ended, so AI replies are paused. Choose a plan to resume.</p>}
              </>
            )}
          </div>
        </div>

        <div className="card p-6">
          <div className="flex items-center justify-between">
            <div className="font-semibold">Usage in {month}</div>
            <span className="text-xs text-ink-500">Resets on the 1st</span>
          </div>
          <div className="mt-4">
            <div className="flex items-baseline justify-between text-sm">
              <span className="flex items-center gap-1.5 font-medium"><Bot className="h-4 w-4 text-brand-600" /> AI replies</span>
              <span className="tabular-nums text-ink-600">{usage?.aiRepliesUsed.toLocaleString('en-IN') ?? '–'} / {usage?.aiRepliesLimit.toLocaleString('en-IN') ?? '–'}</span>
            </div>
            <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-slate-100">
              <div className={`h-full rounded-full ${pct > 90 ? 'bg-saffron-500' : 'bg-brand-500'}`} style={{ width: `${pct}%` }} />
            </div>
          </div>
          <div className="mt-5 grid grid-cols-3 gap-3">
            {[
              { label: 'Received', value: usage?.inboundMessages, icon: ArrowDownLeft },
              { label: 'Sent', value: usage?.outboundMessages, icon: ArrowUpRight },
              { label: 'AI tokens', value: usage?.aiTokens, icon: Cpu },
            ].map(({ label, value, icon: Icon }) => (
              <div key={label} className="rounded-xl bg-slate-50 p-3">
                <div className="flex items-center gap-1.5 text-xs text-ink-500"><Icon className="h-3.5 w-3.5" /> {label}</div>
                <div className="mt-1 font-display text-xl font-bold tabular-nums">{value?.toLocaleString('en-IN') ?? '–'}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <h2 className="mb-4 mt-10 font-display text-xl font-bold">Plan</h2>
      <div className="grid max-w-md gap-5">
        {plans.map((p) => {
          const current = sub?.plan === p.code;
          const featured = true;
          return (
            <div key={p.code} className={`relative flex flex-col rounded-2xl bg-white p-6 ${featured ? 'border-2 border-brand-500 shadow-lift' : 'border border-slate-200 shadow-soft'}`}>
              {featured && <span className="chip absolute -top-3 left-6 bg-brand-600 text-white"><Sparkles className="h-3 w-3" /> All features included</span>}
              <div className="flex items-center justify-between">
                <div className="text-lg font-bold">{p.name}</div>
                {current && <span className="chip bg-slate-100 text-ink-600">Current</span>}
              </div>
              <div className="mt-4 flex items-baseline gap-1">
                <span className="font-display text-4xl font-bold tracking-tight">{rupees(p.monthlyPricePaise)}</span>
                <span className="text-sm text-ink-500">/month</span>
              </div>
              <ul className="mt-6 flex-1 space-y-2.5 text-sm text-ink-700">
                {[
                  `${p.maxWhatsappNumbers} WhatsApp number${p.maxWhatsappNumbers > 1 ? 's' : ''}`,
                  `${p.maxUsers} team member${p.maxUsers > 1 ? 's' : ''}`,
                  `${p.aiRepliesPerMonth.toLocaleString('en-IN')} AI replies / month`,
                  p.pdfKnowledgeBase ? 'PDF knowledge base' : 'FAQ & text knowledge base',
                  'Lead capture & human handover',
                ].map((f) => (
                  <li key={f} className="flex items-center gap-2"><Check className="h-4 w-4 shrink-0 text-brand-600" /> {f}</li>
                ))}
              </ul>
              {current && sub?.status === 'ACTIVE' && sub.usable && (
                <div className="mt-6 flex items-center justify-center gap-2 rounded-xl bg-brand-50 px-4 py-3 text-sm font-semibold text-brand-700">
                  <Check className="h-4 w-4" /> You’re subscribed · paid until {fmtDate(sub.currentPeriodEnd)}
                </div>
              )}
              {isOwner ? (
                <button
                  className={`w-full py-3 ${current && sub?.status === 'ACTIVE' && sub.usable ? 'btn-secondary mt-3' : `mt-6 ${featured ? 'btn-primary' : 'btn-secondary'}`}`}
                  disabled={paying}
                  onClick={() => pay(p.code)}
                >
                  {paying && <Loader2 className="h-4 w-4 animate-spin" />}
                  {current && sub?.status === 'ACTIVE' && sub.usable ? `Add another month · ${rupees(p.monthlyPricePaise)}` : `Pay ${rupees(p.monthlyPricePaise)} for 1 month`}
                </button>
              ) : (
                <p className="mt-3 text-center text-xs text-ink-500">Only the business owner can pay for the plan.</p>
              )}
              {isOwner && sub?.onlinePayments && (
                <p className="mt-3 flex items-center justify-center gap-1.5 text-xs text-ink-500">
                  <ShieldCheck className="h-3.5 w-3.5" /> UPI, cards, net banking and wallets via Razorpay
                </p>
              )}
            </div>
          );
        })}
      </div>
      <p className="mt-5 text-xs text-ink-500">Each payment adds 1 month; nothing is charged automatically. Prices exclude GST, Meta’s WhatsApp conversation charges and usage beyond the plan allowance.</p>

      {history.length > 0 && (
        <div className="mt-10">
          <h2 className="mb-4 font-display text-xl font-bold">Payment history</h2>
          <div className="card max-w-2xl divide-y divide-slate-100">
            {history.map((h) => (
              <div key={h.id} className="flex items-center justify-between gap-4 px-5 py-3.5 text-sm">
                <div>
                  <div className="font-medium">{rupees(h.amountPaise)} · 1 month</div>
                  <div className="text-xs text-ink-500">{fmtDate(h.paidAt ?? h.createdAt)}{h.paymentId ? ` · ${h.paymentId}` : ''}</div>
                </div>
                <span className={`chip ${h.status === 'PAID' ? 'bg-brand-50 text-brand-700' : 'bg-red-50 text-red-700'}`}>{h.status === 'PAID' ? 'Paid' : 'Failed'}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

const fmtDate = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
