import { useCallback, useEffect, useState } from 'react';
import { copyText, formatMoney } from '../../lib';

export const PAYMENT_TABS = [
  { key: 'pending', label: 'Pending' },
  { key: 'confirmed', label: 'Confirmed' },
  { key: 'rejected', label: 'Rejected' },
];

export const FUND_STATUS_LABELS = {
  pending: 'Pending approval',
  active: 'Active',
  completed: 'Completed',
  hidden: 'Hidden',
};

/** Shared list loader: fetch on tab change, handle auth errors, cancel stale requests. */
export function useAdminList(load, tab, onLogout) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const fail = useCallback(
    (err) => {
      if (err.status === 401 || err.status === 403) onLogout();
      else setError(err.message);
    },
    [onLogout],
  );

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    load(tab)
      .then((res) => !cancelled && setData(res))
      .catch((err) => !cancelled && fail(err))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [load, tab, fail]);

  return { data, setData, error, setError, loading, fail };
}

export function Tabs({ tabs, value, onChange, badge }) {
  return (
    <div className="tabs" role="tablist">
      {tabs.map((t) => (
        <button
          key={t.key}
          type="button"
          role="tab"
          aria-selected={value === t.key}
          className={`tab ${value === t.key ? 'active' : ''}`}
          onClick={() => onChange(t.key)}
        >
          {t.label}
          {badge?.key === t.key && badge.count > 0 && <span className="count">{badge.count}</span>}
        </button>
      ))}
    </div>
  );
}

export function TxnId({ value }) {
  return (
    <dd>
      <code>{value ?? '—'}</code>
      {value && (
        <button type="button" className="link-btn" onClick={() => copyText(value)}>
          Copy
        </button>
      )}
    </dd>
  );
}

export function Empty({ children }) {
  return (
    <div className="card empty">
      <p>{children}</p>
    </div>
  );
}

export function ReviewButtons({ busy, onReject, onConfirm }) {
  return (
    <div className="row">
      <button type="button" className="btn btn-danger-outline grow" disabled={busy} onClick={onReject}>
        Reject
      </button>
      <button type="button" className="btn btn-primary grow" disabled={busy} onClick={onConfirm}>
        {busy ? 'Saving…' : 'Confirm'}
      </button>
    </div>
  );
}


/** Small coloured status label. */
export function StatusPill({ status, label }) {
  return <span className={`status status-${status}`}>{label ?? status}</span>;
}

export function Money({ value }) {
  return <span className="num">{formatMoney(value)}</span>;
}

/** Previous / Next page buttons for paginated lists. */
export function Pagination({ meta, onPage }) {
  if (!meta || meta.last_page <= 1) return null;
  return (
    <nav className="pagination" aria-label="Pages">
      <button type="button" className="btn btn-ghost btn-small" disabled={meta.page <= 1} onClick={() => onPage(meta.page - 1)}>
        ← Previous
      </button>
      <span className="muted small">
        Page {meta.page} of {meta.last_page} · {meta.total} total
      </span>
      <button
        type="button"
        className="btn btn-ghost btn-small"
        disabled={meta.page >= meta.last_page}
        onClick={() => onPage(meta.page + 1)}
      >
        Next →
      </button>
    </nav>
  );
}

/** Text search box that waits until typing pauses before searching. */
export function SearchBox({ value, onChange, placeholder }) {
  const [text, setText] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => text !== value && onChange(text), 350);
    return () => clearTimeout(t);
  }, [text, value, onChange]);
  return (
    <input
      type="search"
      className="search-input"
      value={text}
      onChange={(e) => setText(e.target.value)}
      placeholder={placeholder}
      aria-label={placeholder}
    />
  );
}

/** Treat 401/403 from the admin API as "logged out / not allowed". */
export const isAuthError = (err) => err.status === 401 || err.status === 403;

