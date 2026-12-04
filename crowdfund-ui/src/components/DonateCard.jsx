import { useEffect, useId, useState } from 'react';
import { createPortal } from 'react-dom';
import { donateOnline, getCampaign } from '../api';
import { useSession } from '../auth';
import { formatMoney } from '../lib';
import { PAYMENT_LINKS } from '../site';
import DonateSheet from './DonateSheet';
import MethodBadge from './MethodBadge';

const QUICK_AMOUNTS = [100, 250, 500, 1000];

/**
 * "Donate now" card: pick a fund, a payment method and an amount in GMD.
 * - "Pay with mobile money" (Modem Pay, test mode) is the one main choice when the site has it:
 *   tapping Pay goes straight to Modem Pay's page, where the donor picks Wave, AfriMoney or
 *   QMoney. The donor never sees a number, and funds without a payout number still take donations.
 * - Paying the owner's own number is a backup under "Other ways to pay" (closed by default): it
 *   shows that number (never a platform number), then opens the donate sheet for the transaction ID.
 */
export default function DonateCard({ funds, loading }) {
  const session = useSession();
  const uid = useId();
  const [fundId, setFundId] = useState('');
  const [detail, setDetail] = useState(null); // the chosen fund, with its owner's numbers
  const [detailError, setDetailError] = useState('');
  const [method, setMethod] = useState('');
  const [amount, setAmount] = useState('');
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);
  const [paying, setPaying] = useState(false);

  const chosenId = fundId || (funds[0] ? String(funds[0].id) : '');

  useEffect(() => {
    if (!chosenId) return;
    let cancelled = false;
    getCampaign(chosenId, session?.token)
      .then((f) => {
        if (cancelled) return;
        const methods = Array.isArray(f?.payment_methods) ? f.payment_methods : [];
        setDetail({ ...f, payment_methods: methods });
        setDetailError('');
        // Keep the chosen method if this fund offers it; otherwise online first, then its first wallet.
        const keys = [...(f?.online_payment ? [f.online_payment.key] : []), ...methods.map((p) => p.key)];
        setMethod((m) => (keys.includes(m) ? m : (keys[0] ?? '')));
      })
      .catch((err) => !cancelled && setDetailError(err.message));
    return () => {
      cancelled = true;
    };
  }, [chosenId, session?.token]);

  const current = detail && String(detail.id) === chosenId ? detail : null;
  const offered = current?.payment_methods ?? [];
  const online = current?.online_payment ?? null;
  const isOnline = Boolean(online) && method === online.key;
  const chosen = offered.find((p) => p.key === method);
  const canTake = Boolean(online) || offered.length > 0;
  const amountNum = Number(amount);

  async function submit(e) {
    e.preventDefault();
    if (!current) return;
    if (!isOnline && !chosen) return setError('Please choose how you will pay.');
    if (!(amountNum >= 1)) return setError('Please enter an amount of at least D1.');
    if (isOnline && amountNum < online.min_amount) {
      return setError(`Online payments must be at least ${formatMoney(online.min_amount)}.`);
    }
    setError('');
    if (!isOnline) return setOpen(true);

    // Online: straight to Modem Pay's page; it sends the donor back to this fund.
    setPaying(true);
    try {
      const res = await donateOnline(current.id, { amount: amountNum }, session?.token);
      window.location.assign(res.payment_link);
    } catch (err) {
      setError(err.message);
      setPaying(false);
    }
  }

  const pickMethod = (key) => {
    setMethod(key);
    setError('');
  };

  return (
    <section className="donate-card" aria-labelledby={`${uid}-title`}>
      <h2 id={`${uid}-title`} className="donate-card-title">
        Donate now
      </h2>
      <p className="donate-card-lead">Choose a fund and an amount, then pay with mobile money.</p>

      {loading ? (
        <p className="muted">Loading funds…</p>
      ) : funds.length === 0 ? (
        <p className="muted">
          No funds are open for donations yet. <a href="#/start">Start one</a>.
        </p>
      ) : (
        <form className="donate-card-form" onSubmit={submit}>
          <label className="field">
            Fund
            <select
              value={chosenId}
              onChange={(e) => {
                setFundId(e.target.value);
                setError('');
              }}
            >
              {funds.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.title}
                </option>
              ))}
            </select>
          </label>

          {/* Without Modem Pay: the owner's numbers are the choices. */}
          {!online && (
          <fieldset className="donate-card-methods">
            <legend>Pay with</legend>
            <div className="method-pills">
              {PAYMENT_LINKS.map((m) => {
                const available = offered.some((p) => p.key === m.key);
                return (
                  <label key={m.key} className={`method-pill ${method === m.key ? 'selected' : ''} ${available ? '' : 'unavailable'}`}>
                    <input
                      type="radio"
                      name={`${uid}-method`}
                      value={m.key}
                      checked={method === m.key}
                      disabled={!available}
                      onChange={() => pickMethod(m.key)}
                    />
                    <MethodBadge method={m.key} size="sm" />
                    {m.label}
                  </label>
                );
              })}
            </div>
          </fieldset>
          )}

          <fieldset>
            <legend>Amount (GMD)</legend>
            <div className="amount-pills">
              {QUICK_AMOUNTS.map((a) => (
                <button
                  key={a}
                  type="button"
                  className={`amount-pill ${amountNum === a ? 'selected' : ''}`}
                  aria-pressed={amountNum === a}
                  onClick={() => {
                    setAmount(String(a));
                    setError('');
                  }}
                >
                  {formatMoney(a)}
                </button>
              ))}
            </div>
            <div className="money-input">
              <span aria-hidden="true">D</span>
              <input
                type="number"
                inputMode="decimal"
                min="1"
                step="0.01"
                placeholder="Other amount"
                aria-label="Amount in Gambian dalasi (GMD)"
                value={amount}
                onChange={(e) => {
                  setAmount(e.target.value);
                  setError('');
                }}
              />
            </div>
          </fieldset>

          {/* Online: no number at all. Wallet: the owner's own number, never a platform number. */}
          <div className="donate-card-recipient" aria-live="polite">
            {detailError ? (
              <p className="field-error">{detailError}</p>
            ) : !current ? (
              <p className="muted small">Loading…</p>
            ) : !canTake ? (
              <p className="field-warning">This fund can't take donations right now.</p>
            ) : isOnline ? (
              <>
                <span className="donate-card-recipient-label">
                  Pay {amountNum >= 1 ? formatMoney(amountNum) : 'your gift'} with mobile money
                </span>
                <span className="muted small">
                  Choose Wave, AfriMoney or QMoney on Modem Pay's secure page; you come straight back here and it's
                  confirmed automatically.
                  {online.test_mode ? ' Test mode: no real money is taken.' : ''}
                </span>
              </>
            ) : chosen ? (
              <>
                <span className="donate-card-recipient-label">
                  Send {amountNum >= 1 ? formatMoney(amountNum) : 'your gift'} to {chosen.account_name}
                </span>
                <span className="donate-card-number">
                  <MethodBadge method={chosen.key} size="sm" />
                  {chosen.number}
                </span>
                <span className="muted small">The organizer's own {chosen.label} number.</span>
              </>
            ) : (
              <p className="muted small">Choose how you will pay to see the organizer's number.</p>
            )}
          </div>

          {error && (
            <p className="alert alert-error" role="alert">
              {error}
            </p>
          )}

          <button type="submit" className="btn btn-primary btn-lg btn-block" disabled={!current || !canTake || paying}>
            {isOnline
              ? paying
                ? 'Opening Modem Pay…'
                : `Pay${amountNum >= 1 ? ` ${formatMoney(amountNum)}` : ''} with mobile money`
              : online && chosen
                ? `Continue with ${chosen.label}`
                : 'Donate now'}
          </button>
          {online && offered.length > 0 && (
            // Backup: send money yourself to the owner's own number; the owner confirms it. Closed by default.
            <details className="other-ways" key={chosenId}>
              <summary>Other ways to pay</summary>
              <p className="muted small">Send the money yourself to the organizer's own number, then enter the transaction ID.</p>
              <div className="method-pills">
                {offered.map((m) => (
                  <label key={m.key} className={`method-pill ${method === m.key ? 'selected' : ''}`}>
                    <input type="radio" name={`${uid}-method`} value={m.key} checked={method === m.key} onChange={() => pickMethod(m.key)} />
                    <MethodBadge method={m.key} size="sm" />
                    {m.label}
                  </label>
                ))}
              </div>
              {!isOnline && (
                <button type="button" className="link-btn" onClick={() => pickMethod(online.key)}>
                  Pay with mobile money instead
                </button>
              )}
            </details>
          )}
          {current && (
            <a href={`#/fund/${current.id}`} className="donate-card-link">
              Read this fund's story
            </a>
          )}
        </form>
      )}

      {open &&
        current &&
        createPortal(
          <DonateSheet
            campaign={current}
            methods={offered}
            online={online}
            initialMethod={method}
            initialAmount={amountNum}
            onClose={() => setOpen(false)}
          />,
          document.body,
        )}
    </section>
  );
}
