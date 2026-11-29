import { useCallback, useEffect, useState } from 'react';
import { adminReviewTip, adminTips } from '../../api';
import MethodBadge from '../../components/MethodBadge';
import { formatDate, formatMoney } from '../../lib';
import { Empty, PAYMENT_TABS, ReviewButtons, Tabs, TxnId, useAdminList } from './shared';

export default function TipsSection({ token, onLogout, setCount }) {
  const [tab, setTab] = useState('pending');
  const load = useCallback((status) => adminTips(token, status), [token]);
  const { data, setData, error, setError, loading, fail } = useAdminList(load, tab, onLogout);
  const [busyId, setBusyId] = useState(null);

  useEffect(() => {
    if (data) setCount('tips', data.pending_count);
  }, [data, setCount]);

  async function review(t, action) {
    if (action === 'reject' && !window.confirm(`Reject tip ${formatMoney(t.amount)} (${t.transaction_id})?`)) return;
    setBusyId(t.id);
    setError('');
    try {
      const res = await adminReviewTip(token, t.id, action);
      setData((x) => ({
        ...x,
        tips: x.tips.filter((y) => y.id !== t.id),
        pending_count: Math.max(0, x.pending_count - 1),
        confirmed_total: res.confirmed_total,
      }));
    } catch (err) {
      if (err.status === 409) setData((x) => ({ ...x, tips: x.tips.filter((y) => y.id !== t.id) }));
      fail(err);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <>
      <h1 className="admin-title">Tips</h1>
      <div className="tip-total card">
        <p className="muted small">Total confirmed tips</p>
        <p className="tip-total-amount">{data ? formatMoney(data.confirmed_total) : '…'}</p>
        <p className="muted small">Tips go to the platform's own numbers and never count toward a fund.</p>
      </div>

      <Tabs tabs={PAYMENT_TABS} value={tab} onChange={setTab} badge={{ key: 'pending', count: data?.pending_count }} />
      {error && <p className="alert alert-error" role="alert">{error}</p>}
      {loading ? (
        <p className="muted">Loading…</p>
      ) : !data?.tips.length ? (
        <Empty>{tab === 'pending' ? 'No tips to review.' : `No ${tab} tips.`}</Empty>
      ) : (
        <ul className="donation-list">
          {data.tips.map((t) => (
            <li key={t.id} className="card donation">
              <div className="donation-top">
                <MethodBadge method={t.method} />
                <div className="grow">
                  <p className="donation-amount">{formatMoney(t.amount)} tip</p>
                  <p className="muted small">
                    {t.method_label} · {formatDate(t.created_at)}
                  </p>
                </div>
                <span className={`status status-${t.status}`}>{t.status}</span>
              </div>
              <dl className="donation-details">
                <div>
                  <dt>Transaction ID</dt>
                  <TxnId value={t.transaction_id} />
                </div>
                <div>
                  <dt>With donation</dt>
                  <dd>
                    {formatMoney(t.donation.amount)}{' '}
                    <span className={`status status-${t.donation.status}`}>{t.donation.status}</span>
                  </dd>
                </div>
                <div>
                  <dt>Fund</dt>
                  <dd>{t.campaign.title}</dd>
                </div>
                <div>
                  <dt>Donor</dt>
                  <dd>{t.donation.donor_name || <span className="muted">Anonymous</span>}</dd>
                </div>
              </dl>
              {t.status === 'pending' && (
                <ReviewButtons
                  busy={busyId === t.id}
                  onReject={() => review(t, 'reject')}
                  onConfirm={() => review(t, 'confirm')}
                />
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
