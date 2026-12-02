import { useCallback, useEffect, useState } from 'react';
import { adminDonationList, adminReview, getPaymentMethods } from '../../api';
import { DonationHistory, ScreenshotButton } from '../../components/DonationDetails';
import MethodBadge from '../../components/MethodBadge';
import { formatDate, formatMoney } from '../../lib';
import { Empty, Pagination, StatusPill, TxnId, useAdminList } from './shared';

const STATUSES = [
  { key: 'pending', label: 'Pending' },
  { key: 'confirmed', label: 'Confirmed' },
  { key: 'rejected', label: 'Rejected' },
  { key: 'all', label: 'All' },
];

export default function DonationsPage({ token, onLogout, initialStatus = 'pending', setCount }) {
  const [status, setStatus] = useState(initialStatus);
  const [method, setMethod] = useState('');
  const [page, setPage] = useState(1);
  const [methods, setMethods] = useState([]);
  const [busyId, setBusyId] = useState(null);

  useEffect(() => {
    getPaymentMethods().then((r) => setMethods(r.methods)).catch(() => {});
  }, []);

  const load = useCallback(() => adminDonationList(token, { status, method, page }), [token, status, method, page]);
  const { data, setData, error, setError, loading, fail } = useAdminList(load, `${status}|${method}|${page}`, onLogout);

  useEffect(() => {
    if (data) setCount('donations', data.pending_count);
  }, [data, setCount]);

  async function review(d, action) {
    let note = null;
    if (action === 'reject') {
      note = window.prompt(`Reject ${formatMoney(d.amount)} (${d.transaction_id})?\n\nOptional: why?`, '');
      if (note === null) return;
    }
    setBusyId(d.id);
    setError('');
    try {
      const updated = await adminReview(token, d.id, action, note?.trim() || null);
      setData((x) => ({
        ...x,
        pending_count: Math.max(0, x.pending_count - 1),
        donations: status === 'all' ? x.donations.map((y) => (y.id === d.id ? updated : y)) : x.donations.filter((y) => y.id !== d.id),
      }));
    } catch (err) {
      if (err.status === 409) setData((x) => ({ ...x, donations: x.donations.filter((y) => y.id !== d.id) }));
      fail(err);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <>
      <div className="admin-page-head">
        <h1 className="admin-title">Donations</h1>
        {data && <span className="muted">{data.meta.total} shown</span>}
      </div>

      <div className="filters">
        <div className="filter-chips" role="group" aria-label="Filter by status">
          {STATUSES.map((s) => (
            <button
              key={s.key}
              type="button"
              className={`filter-chip ${status === s.key ? 'active' : ''}`}
              aria-pressed={status === s.key}
              onClick={() => {
                setStatus(s.key);
                setPage(1);
              }}
            >
              {s.label}
              {s.key === 'pending' && data?.pending_count > 0 && <span className="chip-count">{data.pending_count}</span>}
            </button>
          ))}
        </div>
        <label className="select-filter">
          <span className="sr-only">Payment method</span>
          <select
            value={method}
            onChange={(e) => {
              setMethod(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All methods</option>
            {methods.map((m) => (
              <option key={m.key} value={m.key}>
                {m.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {error && <p className="alert alert-error" role="alert">{error}</p>}

      {loading && !data ? (
        <p className="muted">Loading…</p>
      ) : !data?.donations.length ? (
        <Empty>No donations match these filters.</Empty>
      ) : (
        <div className={`table-wrap ${loading ? 'is-loading' : ''}`}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Donor</th>
                <th>Fund</th>
                <th className="r">Amount</th>
                <th>Method</th>
                <th>Transaction ID</th>
                <th>Status</th>
                <th>Date</th>
                <th aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {data.donations.map((d) => (
                <tr key={d.id}>
                  <td data-label="Donor" className="cell-main">
                    {d.donor_user ? (
                      <a href={`#/admin/users/${d.donor_user.id}`} className="cell-link">
                        {d.donor_name || d.donor_user.name}
                      </a>
                    ) : (
                      d.donor_name || <span className="muted">Anonymous</span>
                    )}
                    <span className="muted small cell-sub">{d.donor_user ? 'Account' : 'Guest'}</span>
                  </td>
                  <td data-label="Fund">
                    {d.campaign.title}
                    {d.campaign.owner && (
                      <span className="muted small cell-sub">
                        Owner: <a href={`#/admin/users/${d.campaign.owner.id}`}>{d.campaign.owner.name}</a>
                      </span>
                    )}
                  </td>
                  <td data-label="Amount" className="r num strong">
                    {formatMoney(d.amount)}
                    {d.tip && <span className="muted small cell-sub">+ {formatMoney(d.tip.amount)} tip</span>}
                  </td>
                  <td data-label="Method">
                    <span className="method-cell">
                      <MethodBadge method={d.payment_method} size="sm" />
                      {d.payment_method_label}
                    </span>
                    <span className="muted small cell-sub">
                      {d.recipient_number ? `Paid to ${d.recipient_number}` : 'Paid to platform number'}
                    </span>
                    {d.sender_number && <span className="muted small cell-sub">From {d.sender_number}</span>}
                  </td>
                  <td data-label="Transaction ID" className="cell-txn">
                    <dl className="inline-dl"><TxnId value={d.transaction_id} /></dl>
                    {d.has_screenshot && <ScreenshotButton token={token} donationId={d.id} />}
                  </td>
                  <td data-label="Status">
                    <StatusPill status={d.status} />
                    <DonationHistory history={d.history} />
                  </td>
                  <td data-label="Date">
                    {formatDate(d.created_at)}
                    {d.paid_at && <span className="muted small cell-sub">Paid {formatDate(d.paid_at)}</span>}
                  </td>
                  <td data-label="" className="cell-actions">
                    {d.status === 'pending' && (
                      <>
                        <button type="button" className="btn btn-danger-outline btn-small" disabled={busyId === d.id} onClick={() => review(d, 'reject')}>
                          Reject
                        </button>
                        <button type="button" className="btn btn-primary btn-small" disabled={busyId === d.id} onClick={() => review(d, 'confirm')}>
                          Confirm
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Pagination meta={data?.meta} onPage={setPage} />
    </>
  );
}
