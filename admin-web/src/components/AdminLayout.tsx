import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { Building2, Flag, History, LayoutDashboard, LogOut, Menu, ShieldCheck, UserCog, X } from 'lucide-react';
import { useAuth } from '../auth';
import { Logo } from './Logo';
import { Avatar } from './ui';

const NAV = [
  { to: '/', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/businesses', label: 'Businesses', icon: Building2, end: false },
  { to: '/activity', label: 'Activity log', icon: History, end: false },
  { to: '/ai-reports', label: 'Reported AI replies', icon: Flag, end: false },
];

/** Shell for the ChatSaathi team's platform admin panel. */
export default function AdminLayout() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [location.pathname]);

  const sidebar = (
    <div className="flex h-full flex-col bg-ink-950 text-slate-300">
      <div className="flex items-center justify-between px-5 pb-5 pt-5">
        <Link to="/"><Logo dark /></Link>
        <button className="rounded-lg p-1.5 text-slate-400 hover:bg-white/5 lg:hidden" onClick={() => setOpen(false)} aria-label="Close menu">
          <X className="h-5 w-5" />
        </button>
      </div>
      <div className="mx-4 mb-6 flex items-center gap-2.5 rounded-xl border border-saffron-400/20 bg-saffron-400/10 px-3.5 py-3">
        <ShieldCheck className="h-5 w-5 shrink-0 text-saffron-300" />
        <div>
          <div className="text-sm font-semibold text-white">Platform admin</div>
          <div className="text-[11px] text-saffron-100/70">Changes here affect customers</div>
        </div>
      </div>
      <nav className="flex-1 space-y-0.5 px-3">
        {NAV.map(({ to, label, icon: Icon, end }) => (
          <NavLink key={to} to={to} end={end}
            className={({ isActive }) => `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
              isActive ? 'bg-saffron-400 text-ink-950' : 'text-slate-300 hover:bg-white/[0.06] hover:text-white'}`}>
            <Icon className="h-[18px] w-[18px] shrink-0" />
            {label}
          </NavLink>
        ))}
        <NavLink to="/account"
          className={({ isActive }) => `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
            isActive ? 'bg-saffron-400 text-ink-950' : 'text-slate-300 hover:bg-white/[0.06] hover:text-white'}`}>
          <UserCog className="h-[18px] w-[18px] shrink-0" /> My account
        </NavLink>
      </nav>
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
          <button onClick={() => setOpen(true)} className="rounded-lg p-2 text-ink-700 hover:bg-slate-100" aria-label="Open menu"><Menu className="h-5 w-5" /></button>
          <span className="chip bg-saffron-100 text-saffron-600"><ShieldCheck className="h-3.5 w-3.5" /> Admin</span>
          <Avatar name={user?.name} size="sm" />
        </header>
        <main className="mx-auto max-w-[1280px] px-4 py-6 sm:px-6 lg:px-10 lg:py-9">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
