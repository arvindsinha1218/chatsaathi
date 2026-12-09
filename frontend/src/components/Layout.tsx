import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  BookOpen, CreditCard, Gift, LayoutDashboard, LogOut, Menu, MessageSquareText, Settings2, Smartphone, Sparkles, UserCog, Users, X,
} from 'lucide-react';
import { api, type Subscription, type Summary } from '../api';
import { useAuth } from '../auth';
import { Logo } from './Logo';
import { Avatar } from './ui';

type NavItem = { to: string; label: string; icon: typeof LayoutDashboard; badge?: number };

export default function Layout() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(0);
  const [sub, setSub] = useState<Subscription | null>(null);

  useEffect(() => setOpen(false), [location.pathname]);

  useEffect(() => {
    const load = () => api<Summary>('/analytics/summary').then((s) => setPending(s.pendingHumanReplies)).catch(() => undefined);
    load();
    const t = setInterval(load, 30_000);
    api<Subscription>('/billing/subscription').then(setSub).catch(() => undefined);
    return () => clearInterval(t);
  }, []);

  const groups: { title: string; items: NavItem[] }[] = [
    {
      title: 'Workspace',
      items: [
        { to: '/', label: 'Dashboard', icon: LayoutDashboard },
        { to: '/inbox', label: 'Inbox', icon: MessageSquareText, badge: pending },
        { to: '/leads', label: 'Leads', icon: Users },
      ],
    },
    {
      title: 'Assistant',
      items: [
        { to: '/knowledge', label: 'Knowledge Base', icon: BookOpen },
        { to: '/settings', label: 'Business & AI', icon: Settings2 },
        { to: '/whatsapp', label: 'WhatsApp', icon: Smartphone },
      ],
    },
    {
      title: 'Account',
      items: [
        { to: '/billing', label: 'Usage & Billing', icon: CreditCard },
        { to: '/referrals', label: 'Refer & earn', icon: Gift },
        { to: '/account', label: 'My account', icon: UserCog },
      ],
    },
  ];

  const daysLeft = sub ? Math.max(0, Math.ceil((new Date(sub.currentPeriodEnd).getTime() - Date.now()) / 86_400_000)) : null;

  const sidebar = (
    <div className="flex h-full flex-col bg-ink-950 text-slate-300">
      <div className="flex items-center justify-between px-5 pb-6 pt-5">
        <Link to="/"><Logo dark /></Link>
        <button className="rounded-lg p-1.5 text-slate-400 hover:bg-white/5 lg:hidden" onClick={() => setOpen(false)} aria-label="Close menu">
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="mx-4 mb-5 rounded-xl border border-white/5 bg-white/[0.04] px-3.5 py-3">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Business</div>
        <div className="mt-0.5 truncate text-sm font-semibold text-white">{user?.tenantName}</div>
      </div>

      <nav className="flex-1 space-y-6 overflow-y-auto px-3">
        {groups.map((g) => (
          <div key={g.title}>
            <div className="mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-500">{g.title}</div>
            <div className="space-y-0.5">
              {g.items.map(({ to, label, icon: Icon, badge }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={to === '/'}
                  className={({ isActive }) =>
                    `group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                      isActive ? 'bg-brand-600 text-white shadow-sm shadow-black/20' : 'text-slate-300 hover:bg-white/[0.06] hover:text-white'
                    }`
                  }
                >
                  <Icon className="h-[18px] w-[18px] shrink-0 opacity-90" />
                  <span className="flex-1">{label}</span>
                  {!!badge && <span className="rounded-full bg-saffron-400 px-2 py-0.5 text-[11px] font-bold text-ink-950">{badge}</span>}
                </NavLink>
              ))}
            </div>
          </div>
        ))}
      </nav>

      {sub && sub.status === 'TRIAL' && (
        <div className="mx-4 mb-4 rounded-xl bg-gradient-to-br from-brand-700 to-brand-900 p-4 text-white">
          <div className="flex items-center gap-2 text-sm font-semibold"><Sparkles className="h-4 w-4 text-saffron-300" /> Free trial</div>
          <p className="mt-1 text-xs text-brand-100">{daysLeft} day{daysLeft === 1 ? '' : 's'} left on the {sub.planName} plan.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Link to="/billing" className="inline-block rounded-lg bg-white px-3 py-1.5 text-xs font-bold text-brand-800 hover:bg-brand-50">View plans</Link>
            <Link to="/referrals" className="inline-block rounded-lg border border-white/25 px-3 py-1.5 text-xs font-bold text-white hover:bg-white/10">Get free days</Link>
          </div>
        </div>
      )}

      <div className="flex items-center gap-3 border-t border-white/5 px-4 py-4">
        <Avatar name={user?.name} size="sm" />
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-semibold text-white">{user?.name}</div>
          <div className="truncate text-xs text-slate-500">{user?.email}</div>
        </div>
        <button onClick={logout} className="rounded-lg p-2 text-slate-400 hover:bg-white/5 hover:text-white" title="Log out" aria-label="Log out">
          <LogOut className="h-4 w-4" />
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 lg:block">{sidebar}</aside>

      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-ink-950/50" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 shadow-2xl">{sidebar}</aside>
        </div>
      )}

      <div className="lg:pl-64">
        <header className="sticky top-0 z-20 flex items-center justify-between border-b border-slate-200/80 bg-white/90 px-4 py-3 backdrop-blur lg:hidden">
          <button onClick={() => setOpen(true)} className="rounded-lg p-2 text-ink-700 hover:bg-slate-100" aria-label="Open menu">
            <Menu className="h-5 w-5" />
          </button>
          <Logo />
          <Avatar name={user?.name} size="sm" />
        </header>
        <main className="mx-auto max-w-[1280px] px-4 py-6 sm:px-6 lg:px-10 lg:py-9">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
