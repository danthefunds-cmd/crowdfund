import { useCallback, useState } from 'react';
import { adminFundAction, adminFunds } from '../../api';
import MethodBadge from '../../components/MethodBadge';
import ProgressBar from '../../components/ProgressBar';
import { formatMoney } from '../../lib';
import { Empty, FUND_STATUS_LABELS, Pagination, SearchBox, StatusPill, useAdminList } from './shared';

const FILTERS = [
  { key: '', label: 'All' },
  { key: 'pending', label: 'Pending approval' },
  { key: 'active', label: 'Active' },
  { key: 'completed', label: 'Completed' },
  { key: 'hidden', label: 'Hidden' },
];

export default function FundsPage({ token, onLogout, initialStatus = '', setCount }) {
  const [status, setStatus] = useState(initialStatus);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [busyId, setBusyId] = useState(null);
  const load = useCallback(
    () =>
      adminFunds(token, { status, search, page }).then((d) => {
        setCount?.('funds', d.counts.pending);
        return d;
      }),
    [token, status, search, page, setCount],
  );
  const { data, setData, error, setError, loading, fail } = useAdminList(load, `${status}|${search}|${page}`, onLogout);

  async function act(fund, action) {
    if (action === 'hide' && !window.confirm(`Hide "${fund.title}"? It disappears from the site and stops taking donations.`)) return;
    setBusyId(fund.id);
    setError('');
    try {
      const updated = await adminFundAction(token, fund.id, action);
      setData((d) => {
        // Drop the row if it no longer matches the current filter; adjust the pending counter.
        const stillMatches = !status || updated.status === status;
        const counts = { ...d.counts };
        if (fund.status !== updated.status) {
          counts[fund.status] = Math.max(0, (counts[fund.status] ?? 1) - 1);
          counts[updated.status] = (counts[updated.status] ?? 0) + 1;
        }
        setCount?.('funds', counts.pending);
        return {
          ...d,
          counts,
          funds: stillMatches ? d.funds.map((f) => (f.id === fund.id ? updated : f)) : d.funds.filter((f) => f.id !== fund.id),
        };
      });
    } catch (err) {
      err.status === 401 || err.status === 403 ? fail(err) : setError(err.message);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <>
      <div className="admin-page-head">
        <h1 className="admin-title">Funds</h1>
        {data && <span className="muted">{data.meta.total} shown</span>}
      </div>

      <div className="filters">
        <div className="filter-chips" role="group" aria-label="Filter by status">
          {FILTERS.map((f) => (
            <button
              key={f.key}
              type="button"
              className={`filter-chip ${status === f.key ? 'active' : ''}`}
              aria-pressed={status === f.key}
              onClick={() => {
                setStatus(f.key);
                setPage(1);
              }}
            >
              {f.label}
              {f.key && data?.counts?.[f.key] > 0 && <span className="chip-count">{data.counts[f.key]}</span>}
            </button>
          ))}
        </div>
        <SearchBox
          value={search}
          onChange={(v) => {
            setSearch(v);
            setPage(1);
          }}
          placeholder="Search fund title"
        />
      </div>

      {error && <p className="alert alert-error" role="alert">{error}</p>}

      {loading && !data ? (
        <p className="muted">Loading…</p>
      ) : !data?.funds.length ? (
        <Empty>No funds match this filter.</Empty>
      ) : (
        <div className={`table-wrap ${loading ? 'is-loading' : ''}`}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Fund</th>
                <th>Owner</th>
                <th className="r">Goal</th>
                <th className="r">Raised</th>
                <th>Progress</th>
                <th className="r">Donations</th>
                <th>Status</th>
                <th aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {data.funds.map((f) => (
                <tr key={f.id}>
                  <td data-label="Fund" className="cell-main">
                    <a href={`#/fund/${f.id}`} className="cell-link">
                      {f.title}
                    </a>
                  </td>
                  <td data-label="Owner">
                    {f.owner ? (
                      <a href={`#/admin/users/${f.owner.id}`}>{f.owner.name}</a>
                    ) : (
                      <span className="muted" title="Created before accounts existed">
                        {f.organizer_name || '—'} (no account)
                      </span>
                    )}
                    {/* Donors pay the owner's own numbers: show which ones, or warn when there are none. */}
                    <span className="cell-sub">
                      {f.payment_methods.length > 0 ? (
                        <span className="method-cell">
                          {f.payment_methods.map((m) => (
                            <MethodBadge key={m} method={m} size="sm" />
                          ))}
                        </span>
                      ) : (
                        <span className="small text-danger">No payment number: can't take donations</span>
                      )}
                    </span>
                  </td>
                  <td data-label="Goal" className="r num">{formatMoney(f.goal_amount)}</td>
                  <td data-label="Raised" className="r num strong">{formatMoney(f.raised_amount)}</td>
                  <td data-label="Progress" className="cell-progress">
                    <ProgressBar percent={f.progress} size="sm" />
                    <span className="num small">{Math.floor(f.progress)}%</span>
                  </td>
                  <td data-label="Donations" className="r num">{f.donations_count}</td>
                  <td data-label="Status">
                    <StatusPill status={`fund-${f.status}`} label={FUND_STATUS_LABELS[f.status]} />
                  </td>
                  <td data-label="" className="cell-actions">
                    {!f.approved && (
                      <button type="button" className="btn btn-primary btn-small" disabled={busyId === f.id} onClick={() => act(f, 'approve')}>
                        Approve
                      </button>
                    )}
                    {f.hidden ? (
                      <button type="button" className="btn btn-outline btn-small" disabled={busyId === f.id} onClick={() => act(f, 'show')}>
                        Show
                      </button>
                    ) : (
                      <button type="button" className="btn btn-danger-outline btn-small" disabled={busyId === f.id} onClick={() => act(f, 'hide')}>
                        Hide
                      </button>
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
