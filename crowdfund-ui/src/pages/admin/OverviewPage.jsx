import { useEffect, useState } from 'react';
import { adminOverview } from '../../api';
import { formatMoney } from '../../lib';
import { isAuthError } from './shared';

export default function OverviewPage({ token, onLogout }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    adminOverview(token)
      .then((d) => !cancelled && setData(d))
      .catch((err) => !cancelled && (isAuthError(err) ? onLogout() : setError(err.message)));
    return () => {
      cancelled = true;
    };
  }, [token, onLogout]);

  if (error) return <p className="alert alert-error" role="alert">{error}</p>;

  const cards = data
    ? [
        { label: 'Total users', value: data.total_users, href: '#/admin/users', note: data.suspended_users ? `${data.suspended_users} suspended` : null },
        { label: 'Total funds', value: data.total_funds, href: '#/admin/funds' },
        { label: 'Active funds', value: data.active_funds, href: '#/admin/funds?status=active', note: data.completed_funds ? `${data.completed_funds} completed` : null },
        { label: 'Waiting for approval', value: data.pending_funds, href: '#/admin/funds?status=pending', attention: data.pending_funds > 0 },
        { label: 'Confirmed donations', value: formatMoney(data.confirmed_donations_total), href: '#/admin/donations?status=confirmed', note: `${data.confirmed_donations_count} donations`, wide: true },
        { label: 'Pending donations', value: data.pending_donations_count, href: '#/admin/donations', attention: data.pending_donations_count > 0 },
        { label: 'Confirmed tips', value: formatMoney(data.confirmed_tips_total), href: '#/admin/tips', note: data.pending_tips_count ? `${data.pending_tips_count} waiting` : null },
        { label: 'Open reports', value: data.open_reports, href: '#/admin/reports', attention: data.open_reports > 0 },
      ]
    : [];

  return (
    <>
      <h1 className="admin-title">Overview</h1>
      <div className="stat-grid">
        {!data
          ? Array.from({ length: 8 }, (_, i) => <div key={i} className="stat-card skeleton" />)
          : cards.map((c) => (
              <a key={c.label} href={c.href} className={`stat-card ${c.attention ? 'attention' : ''}`}>
                <span className="stat-label">{c.label}</span>
                <span className="stat-value">{c.value}</span>
                {c.note && <span className="stat-note">{c.note}</span>}
              </a>
            ))}
      </div>
    </>
  );
}
