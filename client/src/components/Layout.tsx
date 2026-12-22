import {
  Activity,
  Clock3,
  Layers3,
  LayoutDashboard,
  ListFilter,
  LogOut,
} from 'lucide-react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';

const navigation = [
  { to: '/', name: 'Dashboard', icon: LayoutDashboard },
  { to: '/logs', name: 'Log Explorer', icon: ListFilter },
  { to: '/applications', name: 'Applications', icon: Layers3 },
];

export function Layout({
  logout,
  busy,
  error,
}: {
  logout: () => void;
  busy: boolean;
  error?: string;
}) {
  const { pathname } = useLocation();
  const current = navigation.find(({ to }) => to === pathname)?.name;
  return (
    <div className="shell">
      <aside className="sidebar">
        <NavLink to="/" className="brand" aria-label="LogTrack dashboard">
          <span className="brand-icon">
            <Activity size={21} strokeWidth={2.5} />
          </span>
          <span>LogTrack</span>
        </NavLink>
        <nav aria-label="Main navigation">
          {navigation.map(({ to, name, icon: Icon }) => (
            <NavLink to={to} end key={to}>
              <Icon size={18} />
              <span>{name}</span>
            </NavLink>
          ))}
        </nav>
        <button
          type="button"
          onClick={logout}
          disabled={busy}
          className="sign-out"
          aria-label="Sign out"
        >
          <LogOut size={18} />
          <span>{busy ? 'Signing out…' : 'Sign out'}</span>
        </button>
      </aside>
      <div className="workspace">
        <header className="topbar">
          <span>{current}</span>
          <span>
            <Clock3 size={15} /> UTC timezone
          </span>
        </header>
        <main className="content">
          {error && (
            <p className="inline-error" role="alert">
              {error}
            </p>
          )}
          <Outlet />
        </main>
      </div>
    </div>
  );
}
