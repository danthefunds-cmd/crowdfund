import { useCallback, useEffect, useState } from 'react';
import { adminReportAction, adminReports, adminUnhideFund } from '../../api';
import { formatDate } from '../../lib';
import { Empty, Tabs, useAdminList } from './shared';

const REPORT_TABS = [
  { key: 'open', label: 'Open' },
  { key: 'resolved', label: 'Resolved' },
];

export default function ReportsSection({ token, onLogout, setCount }) {
  const [tab, setTab] = useState('open');
  const load = useCallback((status) => adminReports(token, status), [token]);
  const { data, setData, error, setError, loading, fail } = useAdminList(load, tab, onLogout);
  const [busyId, setBusyId] = useState(null);

  useEffect(() => {
    if (data) setCount('reports', data.open_count);
  }, [data, setCount]);

  async function act(r, action) {
    if (action === 'hide-fund' && !window.confirm(`Hide "${r.fund.title}"? It will disappear from the site and stop taking donations.`)) return;
    setBusyId(r.id);
    setError('');
    try {
      await adminReportAction(token, r.id, action);
      // Hiding a fund closes every open report on it, so drop them all from the open list.
      setData((x) => {
        const removed = x.reports.filter((y) => y.id === r.id || (action === 'hide-fund' && y.fund.id === r.fund.id));
        return {
          ...x,
          reports: x.reports.filter((y) => !removed.includes(y)),
          open_count: Math.max(0, x.open_count - removed.length),
        };
      });
    } catch (err) {
      if (err.status === 409) setData((x) => ({ ...x, reports: x.reports.filter((y) => y.id !== r.id) }));
      fail(err);
    } finally {
      setBusyId(null);
    }
  }

  async function unhide(r) {
    setBusyId(r.id);
    setError('');
    try {
      await adminUnhideFund(token, r.fund.id);
      setData((x) => ({
        ...x,
        reports: x.reports.map((y) => (y.fund.id === r.fund.id ? { ...y, fund: { ...y.fund, hidden: false } } : y)),
      }));
    } catch (err) {
      fail(err);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <>
      <h1 className="admin-title">Reports</h1>
      <Tabs tabs={REPORT_TABS} value={tab} onChange={setTab} badge={{ key: 'open', count: data?.open_count }} />
      {error && <p className="alert alert-error" role="alert">{error}</p>}
      {loading ? (
        <p className="muted">Loading…</p>
      ) : !data?.reports.length ? (
        <Empty>{tab === 'open' ? 'No open reports.' : 'No resolved reports yet.'}</Empty>
      ) : (
        <ul className="donation-list">
          {data.reports.map((r) => (
            <li key={r.id} className="card donation">
              <div className="donation-top">
                <div className="grow">
                  <a href={`#/fund/${r.fund.id}`} className="report-fund">
                    {r.fund.title}
                  </a>
                  <p className="muted small">Reported {formatDate(r.created_at)}</p>
                </div>
                <span className={`status reason-${r.reason}`}>{r.reason_label}</span>
              </div>
              <dl className="donation-details">
                <div>
                  <dt>Note</dt>
                  <dd className="report-note">{r.note || <span className="muted">No note</span>}</dd>
                </div>
                <div>
                  <dt>Reported by</dt>
                  <dd className="dd-stack">
                    <span>{r.reporter.name}</span>
                    <span className="muted small">{r.reporter.email}</span>
                  </dd>
                </div>
                {r.status !== 'open' && (
                  <div>
                    <dt>Outcome</dt>
                    <dd className="dd-stack">
                      <span>{r.status === 'dismissed' ? 'Dismissed' : 'Fund hidden'}</span>
                      {r.reviewed_at && <span className="muted small">{formatDate(r.reviewed_at)}</span>}
                    </dd>
                  </div>
                )}
                <div>
                  <dt>Fund is</dt>
                  <dd>{r.fund.hidden ? <span className="status status-rejected">hidden</span> : 'visible'}</dd>
                </div>
              </dl>
              {r.status === 'open' && (
                <div className="row">
                  <button
                    type="button"
                    className="btn btn-ghost grow"
                    disabled={busyId === r.id}
                    onClick={() => act(r, 'dismiss')}
                  >
                    Dismiss
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger grow"
                    disabled={busyId === r.id}
                    onClick={() => act(r, 'hide-fund')}
                  >
                    {busyId === r.id ? 'Saving…' : 'Hide fund'}
                  </button>
                </div>
              )}
              {r.status !== 'open' && r.fund.hidden && (
                <button
                  type="button"
                  className="btn btn-outline btn-block"
                  disabled={busyId === r.id}
                  onClick={() => unhide(r)}
                >
                  Unhide fund
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
