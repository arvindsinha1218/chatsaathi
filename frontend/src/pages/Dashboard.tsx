import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, BookOpen, Bot, CheckCircle2, Circle, MessageSquareText, Smartphone, UserPlus, Users } from 'lucide-react';
import { api, timeAgo, type Conversation, type DailyPoint, type KnowledgeDoc, type Summary, type WhatsAppAccount } from '../api';
import { useAuth } from '../auth';
import { Avatar, EmptyState, ErrorNote, StatusBadge } from '../components/ui';

function greeting() {
  const h = Number(new Intl.DateTimeFormat('en-IN', { hour: 'numeric', hour12: false, timeZone: 'Asia/Kolkata' }).format(new Date()));
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

function StatCard({ icon: Icon, label, value, hint, tone }: { icon: typeof Bot; label: string; value: string; hint?: string; tone: string }) {
  return (
    <div className="card p-4 sm:p-5">
      <div className="flex items-start justify-between gap-2">
        <div className="text-[13px] font-medium leading-snug text-ink-500 sm:text-sm">{label}</div>
        <span className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl sm:h-9 sm:w-9 ${tone}`}><Icon className="h-4 w-4 sm:h-[18px] sm:w-[18px]" /></span>
      </div>
      <div className="mt-3 font-display text-[26px] font-bold leading-none tracking-tight tabular-nums sm:text-[32px]">{value}</div>
      {hint && <div className="mt-2 text-[11px] leading-snug text-ink-500 sm:text-xs">{hint}</div>}
    </div>
  );
}

function niceMax(v: number) {
  if (v <= 4) return 4;
  const pow = Math.pow(10, Math.floor(Math.log10(v)));
  const n = v / pow;
  return (n <= 2 ? 2 : n <= 5 ? 5 : 10) * pow;
}

function ActivityChart({ data }: { data: DailyPoint[] }) {
  const W = 680, H = 230, L = 34, R = 8, T = 10, B = 28;
  const max = niceMax(Math.max(0, ...data.map((d) => d.customer + d.ai + d.team)));
  const slot = (W - L - R) / Math.max(1, data.length);
  const bw = Math.min(26, slot * 0.58);
  const y = (v: number) => T + (H - T - B) * (1 - v / max);
  const ticks = [0, max / 4, max / 2, (3 * max) / 4, max];
  const empty = data.every((d) => d.customer + d.ai + d.team === 0);

  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Messages per day for the last 14 days">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} className="stroke-slate-200" strokeDasharray={t === 0 ? undefined : '3 4'} />
            <text x={L - 8} y={y(t) + 4} textAnchor="end" className="fill-slate-400 text-[11px] tabular-nums">{Math.round(t)}</text>
          </g>
        ))}
        {data.map((d, i) => {
          const x = L + i * slot + (slot - bw) / 2;
          let acc = 0;
          const seg = (v: number, cls: string, key: string) => {
            if (v <= 0) return null;
            const top = y(acc + v), bottom = y(acc);
            acc += v;
            return <rect key={key} x={x} y={top} width={bw} height={Math.max(0, bottom - top)} rx={3} className={cls} />;
          };
          const date = new Date(d.date + 'T00:00:00');
          return (
            <g key={d.date}>
              {seg(d.customer, 'fill-slate-300', 'c')}
              {seg(d.ai, 'fill-brand-500', 'a')}
              {seg(d.team, 'fill-saffron-400', 't')}
              {(data.length - 1 - i) % 2 === 0 && (
                <text x={x + bw / 2} y={H - 8} textAnchor="middle" className="fill-slate-400 text-[11px]">
                  {date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
                </text>
              )}
              <title>{`${d.date}: ${d.customer} from customers, ${d.ai} AI replies, ${d.team} team replies`}</title>
            </g>
          );
        })}
      </svg>
      {empty && (
        <div className="absolute inset-0 flex items-center justify-center">
          <span className="rounded-full bg-white px-3 py-1 text-xs font-medium text-ink-500 shadow-soft">No messages yet. Activity appears here once WhatsApp is connected.</span>
        </div>
      )}
    </div>
  );
}

function UsageRing({ used, limit }: { used: number; limit: number }) {
  const pct = limit > 0 ? Math.min(1, used / limit) : 0;
  const r = 52, c = 2 * Math.PI * r;
  return (
    <svg viewBox="0 0 128 128" className="h-24 w-24 shrink-0 sm:h-32 sm:w-32" aria-hidden="true">
      <circle cx="64" cy="64" r={r} className="fill-none stroke-slate-100" strokeWidth="12" />
      {pct > 0 && (
        <circle cx="64" cy="64" r={r} className={`fill-none ${pct > 0.9 ? 'stroke-saffron-500' : 'stroke-brand-500'}`} strokeWidth="12" strokeLinecap="round"
          strokeDasharray={`${c * pct} ${c}`} transform="rotate(-90 64 64)" />
      )}
      <text x="64" y="62" textAnchor="middle" className="fill-ink-900 font-display text-[24px] font-bold">{Math.round(pct * 100)}%</text>
      <text x="64" y="80" textAnchor="middle" className="fill-slate-400 text-[10px]">used</text>
    </svg>
  );
}

export default function Dashboard() {
  const { user } = useAuth();
  const [s, setS] = useState<Summary | null>(null);
  const [daily, setDaily] = useState<DailyPoint[]>([]);
  const [convs, setConvs] = useState<Conversation[]>([]);
  const [numbers, setNumbers] = useState<WhatsAppAccount[] | null>(null);
  const [docs, setDocs] = useState<KnowledgeDoc[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<Summary>('/analytics/summary').then(setS).catch((e) => setError(e.message));
    api<DailyPoint[]>('/analytics/daily?days=14').then(setDaily).catch(() => setDaily([]));
    api<Conversation[]>('/conversations').then((c) => setConvs(c.slice(0, 5))).catch(() => undefined);
    api<WhatsAppAccount[]>('/whatsapp/numbers').then(setNumbers).catch(() => setNumbers([]));
    api<KnowledgeDoc[]>('/knowledge/documents').then(setDocs).catch(() => setDocs([]));
  }, []);

  const steps = [
    { done: true, label: 'Create your account', to: '/settings' },
    { done: (docs?.length ?? 0) > 0, label: 'Add business knowledge', to: '/knowledge', icon: BookOpen },
    { done: (numbers?.length ?? 0) > 0, label: 'Connect WhatsApp number', to: '/whatsapp', icon: Smartphone },
    { done: convs.length > 0, label: 'Receive your first enquiry', to: '/inbox', icon: MessageSquareText },
  ];
  const doneCount = steps.filter((x) => x.done).length;
  const fmt = (n: number | undefined) => (n == null ? '–' : n.toLocaleString('en-IN'));

  return (
    <div>
      <div className="mb-7">
        <h1 className="font-display text-[28px] font-bold tracking-tight">{greeting()}, {user?.name.split(' ')[0]}</h1>
        <p className="mt-1 text-sm text-ink-500">Here is how your WhatsApp assistant is doing.</p>
      </div>
      <ErrorNote message={error} />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard icon={MessageSquareText} label="Today's messages" value={fmt(s?.messagesToday)} hint="Sent and received today" tone="bg-sky-50 text-sky-600" />
        <StatCard icon={UserPlus} label="New leads" value={fmt(s?.newLeadsThisWeek)} hint={s ? `Last 7 days · ${s.totalLeads} total` : undefined} tone="bg-violet-50 text-violet-600" />
        <StatCard icon={Bot} label="Handled by AI" value={s?.aiHandledPercent == null ? '–' : `${s.aiHandledPercent}%`} hint="Share of replies this month" tone="bg-brand-50 text-brand-600" />
        <StatCard icon={Users} label="Waiting for your team" value={fmt(s?.pendingHumanReplies)} hint={s ? `${s.openConversations} open with AI` : undefined} tone="bg-saffron-50 text-saffron-600" />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <div className="card p-4 sm:p-6 xl:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-semibold">Conversation activity</h2>
              <p className="text-xs text-ink-500">Messages per day, last 14 days</p>
            </div>
            <div className="flex flex-wrap gap-4 text-xs font-medium text-ink-600">
              <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-slate-300" /> Customers</span>
              <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-brand-500" /> AI replies</span>
              <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-saffron-400" /> Team replies</span>
            </div>
          </div>
          <div className="mt-5">{daily.length > 0 && <ActivityChart data={daily} />}</div>
        </div>

        <div className="space-y-6">
          <div className="card flex items-center gap-4 p-4 sm:gap-5 sm:p-6">
            <UsageRing used={s?.aiRepliesUsed ?? 0} limit={s?.aiRepliesLimit ?? 0} />
            <div>
              <h2 className="font-semibold">AI replies</h2>
              <p className="mt-1 font-display text-2xl font-bold tabular-nums">{fmt(s?.aiRepliesUsed)}<span className="text-base font-medium text-ink-500"> / {fmt(s?.aiRepliesLimit)}</span></p>
              <p className="mt-1 text-xs text-ink-500">This month’s allowance</p>
              <Link to="/billing" className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-brand-700 hover:underline">Usage details <ArrowRight className="h-3 w-3" /></Link>
            </div>
          </div>

          {doneCount < steps.length && (
            <div className="card p-6">
              <div className="flex items-center justify-between">
                <h2 className="font-semibold">Get set up</h2>
                <span className="text-xs font-semibold text-ink-500">{doneCount} of {steps.length}</span>
              </div>
              <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-100">
                <div className="h-full rounded-full bg-brand-500 transition-all" style={{ width: `${(doneCount / steps.length) * 100}%` }} />
              </div>
              <ul className="mt-4 space-y-1">
                {steps.map((st) => (
                  <li key={st.label}>
                    <Link to={st.to} className="flex items-center gap-3 rounded-lg px-2 py-2 text-sm hover:bg-slate-50">
                      {st.done ? <CheckCircle2 className="h-5 w-5 text-brand-500" /> : <Circle className="h-5 w-5 text-slate-300" />}
                      <span className={st.done ? 'text-ink-500 line-through' : 'font-medium text-ink-800'}>{st.label}</span>
                      {!st.done && <ArrowRight className="ml-auto h-4 w-4 text-slate-400" />}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>

      <div className="card mt-6">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <h2 className="font-semibold">Recent conversations</h2>
          <Link to="/inbox" className="inline-flex items-center gap-1 text-sm font-semibold text-brand-700 hover:underline">Open inbox <ArrowRight className="h-4 w-4" /></Link>
        </div>
        {convs.length === 0 ? (
          <EmptyState icon={MessageSquareText} title="No conversations yet" text="When customers message your WhatsApp number, their conversations show up here." />
        ) : (
          <ul className="divide-y divide-slate-100">
            {convs.map((c) => (
              <li key={c.id}>
                <Link to="/inbox" className="flex items-center gap-3 px-4 py-3.5 hover:bg-slate-50 sm:gap-4 sm:px-6">
                  <Avatar name={c.contactName || c.contactPhone} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-semibold">{c.contactName || `+${c.contactPhone}`}</div>
                    <div className="truncate text-sm text-ink-500">{c.lastMessagePreview}</div>
                  </div>
                  <StatusBadge status={c.status} />
                  <span className="hidden w-20 text-right text-xs text-ink-500 sm:block">{timeAgo(c.lastMessageAt)}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
