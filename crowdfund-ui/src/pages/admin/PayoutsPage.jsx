import { useCallback, useState } from 'react';
import { adminPayouts, adminRecordPayout } from '../../api';
import { formatDate, formatMoney } from '../../lib';
import { Empty, useAdminList } from './shared';

/**
 * Online money (Modem Pay) per fund: collected, paid out to the owner, balance.
 * Online donations land in the platform's Modem Pay account, so the admin pays
 * owners out and records it here. Test mode: recording a payout moves no money.
 */
export default function PayoutsPage({ token, onLogout }) {
  const load = useCallback(() => adminPayouts(token), [token]);
  const { data, setData, error, setError, loading, fail } = useAdminList(load, 'all', onLogout);
  const [form, setForm] = useState({}); // fundId -> { amount, note }
  const [busyId, setBusyId] = useState(null);
  const [done, setDone] = useState('');

  async function record(e, row) {
    e.preventDefault();
    const f = form[row.fund.id] ?? {};
    const amount = Number(f.amount ?? row.balance);
    if (!(amount >= 1)) return setError('Enter an amount of at least D1.');
    if (amount > row.balance) return setError(`You can pay out at most ${formatMoney(row.balance)} for “${row.fund.title}”.`);
    setBusyId(row.fund.id);
    setError('');
    setDone('');
    try {
      const res = await adminRecordPayout(token, row.fund.id, amount, f.note?.trim());
      setData((x) => {
        const funds = x.funds.map((r) =>
          r.fund.id === row.fund.id
            ? { ...r, collected_online: res.collected_online, paid_out: res.paid_out, balance: res.balance, payouts: [res.payout, ...r.payouts] }
            : r,
        );
        const sum = (k) => Math.round(funds.reduce((t, r) => t + r[k], 0) * 100) / 100;
        return { ...x, funds, totals: { collected_online: sum('collected_online'), paid_out: sum('paid_out'), balance: sum('balance') } };
      });
      setForm((x) => ({ ...x, [row.fund.id]: {} }));
      setDone(`${res.message} ${formatMoney(amount)} to the owner of “${row.fund.title}”.`);
    } catch (err) {
      fail(err);
    } finally {
      setBusyId(null);
    }
  }

  const setField = (id, key, value) => setForm((x) => ({ ...x, [id]: { ...x[id], [key]: value } }));

  return (
    <>
      <h1 className="admin-title">Payouts</h1>
      <p className="alert alert-warning">
        <strong>Test mode: payouts are simulated.</strong> Recording a payout keeps a record but moves no money. Real
        payouts would need a Modem Pay business account (with payouts or sub-accounts) and identity checks of fund
        owners first.
      </p>

      {data && (
        <div className="payout-totals card">
          <div>
            <p className="muted small">Collected online</p>
            <p className="payout-total">{formatMoney(data.totals.collected_online)}</p>
          </div>
          <div>
            <p className="muted small">Paid out</p>
            <p className="payout-total">{formatMoney(data.totals.paid_out)}</p>
          </div>
          <div>
            <p className="muted small">Balance owed to owners</p>
            <p className="payout-total">{formatMoney(data.totals.balance)}</p>
          </div>
        </div>
      )}

      {error && <p className="alert alert-error" role="alert">{error}</p>}
      {done && <p className="alert alert-success" role="status">{done}</p>}

      {loading ? (
        <p className="muted">Loading…</p>
      ) : !data?.funds.length ? (
        <Empty>No fund has collected money online yet.</Empty>
      ) : (
        <ul className="donation-list">
          {data.funds.map((row) => {
            const f = form[row.fund.id] ?? {};
            return (
              <li key={row.fund.id} className="card donation payout-fund">
                <div className="donation-top">
                  <div className="grow">
                    <p className="donation-amount">
                      <a href={`#/fund/${row.fund.id}`}>{row.fund.title}</a>
                    </p>
                    <p className="muted small">Owner: {row.owner?.name ?? '—'}</p>
                  </div>
                </div>
                <dl className="donation-details">
                  <div>
                    <dt>Collected online</dt>
                    <dd>{formatMoney(row.collected_online)}</dd>
                  </div>
                  <div>
                    <dt>Paid out</dt>
                    <dd>{formatMoney(row.paid_out)}</dd>
                  </div>
                  <div>
                    <dt>Balance</dt>
                    <dd>
                      <strong>{formatMoney(row.balance)}</strong>
                    </dd>
                  </div>
                </dl>

                {row.balance > 0 && (
                  <form className="payout-form" onSubmit={(e) => record(e, row)}>
                    <label className="field">
                      Amount (D)
                      <input
                        type="number"
                        inputMode="decimal"
                        min="1"
                        step="0.01"
                        max={row.balance}
                        value={f.amount ?? row.balance}
                        onChange={(e) => setField(row.fund.id, 'amount', e.target.value)}
                      />
                    </label>
                    <label className="field grow">
                      Note <span className="optional">(optional)</span>
                      <input
                        maxLength={255}
                        value={f.note ?? ''}
                        onChange={(e) => setField(row.fund.id, 'note', e.target.value)}
                        placeholder="e.g. Simulated transfer to the owner's Wave number"
                      />
                    </label>
                    <button type="submit" className="btn btn-primary" disabled={busyId === row.fund.id}>
                      {busyId === row.fund.id ? 'Recording…' : 'Record simulated payout'}
                    </button>
                  </form>
                )}

                {row.payouts.length > 0 && (
                  <details className="donation-history">
                    <summary>Payouts ({row.payouts.length})</summary>
                    <ol>
                      {row.payouts.map((p) => (
                        <li key={p.id}>
                          <time dateTime={p.created_at}>{formatDate(p.created_at)}</time> · <strong>{formatMoney(p.amount)}</strong>
                          {p.simulated && ' (simulated)'} · by {p.recorded_by ?? 'admin'}
                          {p.note && <span className="muted"> · “{p.note}”</span>}
                        </li>
                      ))}
                    </ol>
                  </details>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
