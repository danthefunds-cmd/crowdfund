import { useCallback, useState } from 'react';
import { adminSetSuspended, adminUsers } from '../../api';
import { formatDay, formatMoney } from '../../lib';
import { Empty, Pagination, SearchBox, StatusPill, useAdminList } from './shared';

/** "Suspend" / "Unsuspend" button shared by the list and the detail page. */
export function SuspendButton({ token, user, onChanged, onError, block = false }) {
  const [busy, setBusy] = useState(false);
  if (user.is_admin) return <span className="muted small">Admin</span>;

  async function toggle() {
    const suspend = !user.suspended;
    if (suspend && !window.confirm(`Suspend ${user.name}? They will be logged out and can't log in, start funds or donate while logged in.`)) return;
    setBusy(true);
    try {
      onChanged(await adminSetSuspended(token, user.id, suspend));
    } catch (err) {
      onError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <button
      type="button"
      className={`btn btn-small ${user.suspended ? 'btn-outline' : 'btn-danger-outline'} ${block ? 'btn-block' : ''}`}
      disabled={busy}
      onClick={toggle}
    >
      {busy ? 'Saving…' : user.suspended ? 'Unsuspend' : 'Suspend'}
    </button>
  );
}

export function PayoutList({ accounts }) {
  const saved = accounts.filter((a) => a.number);
  if (!saved.length) return <span className="muted">None</span>;
  return (
    <ul className="payout-list">
      {saved.map((a) => (
        <li key={a.method}>
          <span className="muted">{a.label}</span>
          <span className="num">{a.number}</span>
          {a.needs_update && <span className="small text-danger"> (old 7-digit, not shown to donors)</span>}
        </li>
      ))}
    </ul>
  );
}

export default function UsersPage({ token, onLogout }) {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const params = `${search}|${page}`;
  const load = useCallback(() => adminUsers(token, { search, page }), [token, search, page]);
  const { data, setData, error, setError, loading, fail } = useAdminList(load, params, onLogout);

  const replaceUser = (u) => setData((d) => ({ ...d, users: d.users.map((x) => (x.id === u.id ? u : x)) }));

  return (
    <>
      <div className="admin-page-head">
        <h1 className="admin-title">Users</h1>
        {data && <span className="muted">{data.meta.total} total</span>}
      </div>

      <div className="filters">
        <SearchBox
          value={search}
          onChange={(v) => {
            setSearch(v);
            setPage(1);
          }}
          placeholder="Search name or email"
        />
      </div>

      {error && <p className="alert alert-error" role="alert">{error}</p>}

      {loading && !data ? (
        <p className="muted">Loading…</p>
      ) : !data?.users.length ? (
        <Empty>{search ? `No users match "${search}".` : 'No users yet.'}</Empty>
      ) : (
        <div className={`table-wrap ${loading ? 'is-loading' : ''}`}>
          <table className="data-table">
            <thead>
              <tr>
                <th>User</th>
                <th>Phone</th>
                <th>Joined</th>
                <th className="r">Funds</th>
                <th className="r">Received</th>
                <th className="r">Donated</th>
                <th>Payout accounts</th>
                <th aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {data.users.map((u) => (
                <tr key={u.id} className={u.suspended ? 'row-muted' : ''}>
                  <td data-label="User" className="cell-main">
                    <a href={`#/admin/users/${u.id}`} className="cell-link">
                      {u.name}
                    </a>
                    <span className="muted small cell-sub">{u.email}</span>
                    {u.suspended && <StatusPill status="rejected" label="Suspended" />}
                    {u.is_admin && <StatusPill status="confirmed" label="Admin" />}
                  </td>
                  <td data-label="Phone" className="num">{u.phone || <span className="muted">—</span>}</td>
                  <td data-label="Joined" className="num">{formatDay(u.joined_at)}</td>
                  <td data-label="Funds" className="r num">{u.funds_count}</td>
                  <td data-label="Received" className="r num">{formatMoney(u.received_total)}</td>
                  <td data-label="Donated" className="r num">{formatMoney(u.donated_total)}</td>
                  <td data-label="Payout accounts">
                    <PayoutList accounts={u.payout_accounts} />
                  </td>
                  <td data-label="" className="cell-actions">
                    <SuspendButton
                      token={token}
                      user={u}
                      onChanged={replaceUser}
                      onError={(err) => (err.status === 401 ? fail(err) : setError(err.message))}
                    />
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
