import { useCallback, useState } from 'react';
import { adminUser } from '../../api';
import Avatar from '../../components/Avatar';
import { formatDate, formatDay, formatMoney } from '../../lib';
import { Empty, FUND_STATUS_LABELS, StatusPill, useAdminList } from './shared';
import { PayoutList, SuspendButton } from './UsersPage';

function DonationTable({ rows, empty, showDonor }) {
  if (!rows.length) return <Empty>{empty}</Empty>;
  return (
    <div className="table-wrap">
      <table className="data-table">
        <thead>
          <tr>
            <th>Date</th>
            {showDonor && <th>Donor</th>}
            <th>Fund</th>
            <th className="r">Amount</th>
            <th>Method</th>
            <th>Transaction ID</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((d) => (
            <tr key={d.id}>
              <td data-label="Date">{formatDate(d.created_at)}</td>
              {showDonor && <td data-label="Donor">{d.donor_name || <span className="muted">Anonymous</span>}</td>}
              <td data-label="Fund">{d.fund?.title ?? '—'}</td>
              <td data-label="Amount" className="r num strong">{formatMoney(d.amount)}</td>
              <td data-label="Method">{d.method_label}</td>
              <td data-label="Transaction ID"><code>{d.transaction_id ?? '—'}</code></td>
              <td data-label="Status"><StatusPill status={d.status} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function UserDetailPage({ token, onLogout, id }) {
  const load = useCallback(() => adminUser(token, id), [token, id]);
  const { data, setData, error, setError, loading, fail } = useAdminList(load, id, onLogout);
  const [tab, setTab] = useState('funds');

  if (loading && !data) return <p className="muted">Loading…</p>;
  if (error && !data) {
    return (
      <>
        <a href="#/admin/users" className="back-link">← All users</a>
        <p className="alert alert-error" role="alert">{error.includes('No query') ? 'User not found.' : error}</p>
      </>
    );
  }
  if (!data) return null;

  const { user, funds, donations_given: given, donations_received: received } = data;

  return (
    <>
      <a href="#/admin/users" className="back-link">← All users</a>

      <section className="card user-head">
        <Avatar name={user.name} size={56} />
        <div className="grow">
          <h1 className="admin-title user-name">
            {user.name}
            {user.suspended && <StatusPill status="rejected" label="Suspended" />}
            {user.is_admin && <StatusPill status="confirmed" label="Admin" />}
          </h1>
          <p className="muted small">{user.email}</p>
        </div>
        <SuspendButton
          token={token}
          user={user}
          onChanged={(u) => setData((d) => ({ ...d, user: u }))}
          onError={(err) => (err.status === 401 ? fail(err) : setError(err.message))}
        />
      </section>

      {error && <p className="alert alert-error" role="alert">{error}</p>}

      <div className="detail-grid">
        <section className="card">
          <h2 className="card-title">Account details</h2>
          <dl className="kv">
            <div><dt>Phone</dt><dd className="num">{user.phone || <span className="muted">Not given</span>}</dd></div>
            <div><dt>Joined</dt><dd>{formatDay(user.joined_at)}</dd></div>
            {user.suspended_at && <div><dt>Suspended</dt><dd>{formatDate(user.suspended_at)}</dd></div>}
            <div><dt>Payout accounts</dt><dd><PayoutList accounts={user.payout_accounts} /></dd></div>
          </dl>
        </section>
        <section className="card">
          <h2 className="card-title">Totals</h2>
          <dl className="kv">
            <div><dt>Funds started</dt><dd className="num">{user.funds_count}</dd></div>
            <div><dt>Confirmed received</dt><dd className="num strong">{formatMoney(user.received_total)}</dd></div>
            <div><dt>Confirmed donated</dt><dd className="num strong">{formatMoney(user.donated_total)}</dd></div>
          </dl>
        </section>
      </div>

      <div className="tabs detail-tabs" role="tablist">
        {[
          ['funds', `Funds (${funds.length})`],
          ['given', `Donations given (${given.length})`],
          ['received', `Donations received (${received.length})`],
        ].map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            className={`tab ${tab === key ? 'active' : ''}`}
            onClick={() => setTab(key)}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'funds' &&
        (funds.length ? (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Fund</th>
                  <th className="r">Goal</th>
                  <th className="r">Raised</th>
                  <th className="r">Donations</th>
                  <th>Status</th>
                  <th>Created</th>
                </tr>
              </thead>
              <tbody>
                {funds.map((f) => (
                  <tr key={f.id}>
                    <td data-label="Fund" className="cell-main">{f.title}</td>
                    <td data-label="Goal" className="r num">{formatMoney(f.goal_amount)}</td>
                    <td data-label="Raised" className="r num strong">{formatMoney(f.raised_amount)}</td>
                    <td data-label="Donations" className="r num">{f.donations_count}</td>
                    <td data-label="Status"><StatusPill status={`fund-${f.status}`} label={FUND_STATUS_LABELS[f.status]} /></td>
                    <td data-label="Created">{formatDate(f.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty>This user hasn't started any funds.</Empty>
        ))}
      {tab === 'given' && (
        <DonationTable rows={given} empty="No donations made while logged in." />
      )}
      {tab === 'received' && (
        <DonationTable rows={received} empty="No donations to this user's funds yet." showDonor />
      )}
      <p className="muted small table-note">Lists show up to the 100 most recent donations.</p>
    </>
  );
}
