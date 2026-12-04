import { useCallback, useEffect, useState } from 'react';
import { adminLogin, adminLogout, adminOverview } from '../api';
import DonationsPage from './admin/DonationsPage';
import FundsPage from './admin/FundsPage';
import OverviewPage from './admin/OverviewPage';
import PayoutsPage from './admin/PayoutsPage';
import ReportsPage from './admin/ReportsPage';
import TipsPage from './admin/TipsPage';
import UserDetailPage from './admin/UserDetailPage';
import UsersPage from './admin/UsersPage';
import { isAuthError } from './admin/shared';

const TOKEN_KEY = 'crowdfund_admin_token';

const MENU = [
  { key: 'overview', label: 'Overview', href: '#/admin' },
  { key: 'users', label: 'Users', href: '#/admin/users' },
  { key: 'funds', label: 'Funds', href: '#/admin/funds' },
  { key: 'donations', label: 'Donations', href: '#/admin/donations' },
  { key: 'tips', label: 'Tips', href: '#/admin/tips' },
  { key: 'payouts', label: 'Payouts', href: '#/admin/payouts' },
  { key: 'reports', label: 'Reports', href: '#/admin/reports' },
];

function readToken() {
  try {
    return sessionStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

function saveToken(token) {
  try {
    if (token) sessionStorage.setItem(TOKEN_KEY, token);
    else sessionStorage.removeItem(TOKEN_KEY);
  } catch {
    /* storage unavailable: login lasts until page reload */
  }
}

/** Admin area. `path` is e.g. "/admin", "/admin/users/5"; `query` holds ?status=… from overview links. */
export default function Admin({ path = '/admin', query }) {
  const [token, setToken] = useState(readToken);

  const handleLogin = (t) => {
    saveToken(t);
    setToken(t);
  };

  const handleLogout = useCallback(() => {
    saveToken(null);
    setToken(null);
  }, []);

  return token ? (
    <Dashboard token={token} onLogout={handleLogout} path={path} query={query} />
  ) : (
    <Login onLogin={handleLogin} />
  );
}

function Login({ onLogin }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const { token } = await adminLogin(email, password);
      onLogin(token);
    } catch (err) {
      setError(err.status === 429 ? 'Too many attempts. Wait a minute and try again.' : err.message);
      setSaving(false);
    }
  }

  return (
    <div className="container section narrow">
      <form className="card stack" onSubmit={submit}>
        <h1 className="page-title">Admin login</h1>
        <label className="field">
          Email
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="username" />
        </label>
        <label className="field">
          Password
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            autoComplete="current-password"
          />
        </label>
        {error && <p className="alert alert-error" role="alert">{error}</p>}
        <button type="submit" className="btn btn-primary btn-block" disabled={saving}>
          {saving ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
    </div>
  );
}

function Dashboard({ token, onLogout, path, query }) {
  const parts = path.split('/').filter(Boolean); // ["admin", "users", "5"]
  const section = MENU.some((m) => m.key === parts[1]) ? parts[1] : 'overview';
  const userId = section === 'users' && /^\d+$/.test(parts[2] ?? '') ? parts[2] : null;
  const statusParam = query?.get('status') ?? '';

  // Badge counters in the menu (things waiting for an admin).
  const [counts, setCounts] = useState({});
  const setCount = useCallback((key, n) => setCounts((c) => (c[key] === n ? c : { ...c, [key]: n })), []);

  useEffect(() => {
    adminOverview(token)
      .then((o) =>
        setCounts({
          funds: o.pending_funds,
          donations: o.pending_donations_count,
          tips: o.pending_tips_count,
          reports: o.open_reports,
        }),
      )
      .catch((err) => isAuthError(err) && onLogout());
  }, [token, onLogout, section]);

  async function logout() {
    await adminLogout(token).catch(() => {});
    onLogout();
  }

  const props = { token, onLogout, setCount };

  let page;
  if (section === 'users') page = userId ? <UserDetailPage {...props} id={userId} key={userId} /> : <UsersPage {...props} />;
  else if (section === 'funds') page = <FundsPage {...props} initialStatus={statusParam} key={statusParam} />;
  else if (section === 'donations') page = <DonationsPage {...props} initialStatus={statusParam || 'pending'} key={statusParam} />;
  else if (section === 'tips') page = <TipsPage {...props} />;
  else if (section === 'payouts') page = <PayoutsPage {...props} />;
  else if (section === 'reports') page = <ReportsPage {...props} />;
  else page = <OverviewPage {...props} />;

  return (
    <div className="admin-shell">
      <aside className="admin-sidebar">
        <p className="admin-sidebar-label">Admin</p>
        <nav className="admin-menu" aria-label="Admin menu">
          {MENU.map((m) => (
            <a key={m.key} href={m.href} className={section === m.key ? 'active' : ''} aria-current={section === m.key ? 'page' : undefined}>
              <span>{m.label}</span>
              {counts[m.key] > 0 && <span className="count">{counts[m.key]}</span>}
            </a>
          ))}
        </nav>
        <button type="button" className="btn btn-ghost btn-small admin-logout" onClick={logout}>
          Log out
        </button>
      </aside>
      <div className="admin-main">{page}</div>
    </div>
  );
}
