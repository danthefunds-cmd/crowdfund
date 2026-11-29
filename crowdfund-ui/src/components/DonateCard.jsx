import { useEffect, useId, useState } from 'react';
import { createPortal } from 'react-dom';
import { getCampaign } from '../api';
import { useSession } from '../auth';
import { formatMoney } from '../lib';
import { PAYMENT_LINKS } from '../site';
import DonateSheet from './DonateSheet';
import MethodBadge from './MethodBadge';

const QUICK_AMOUNTS = [100, 250, 500, 1000];

/**
 * "Donate now" card: pick a fund, a payment method and an amount in GMD.
 * It shows the fund owner's own number for the chosen method (from the
 * fund's payment_methods, never a platform number), then opens the usual
 * donate sheet to collect the transaction ID.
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
        // Keep the chosen method if this fund offers it, otherwise pick its first one.
        setMethod((m) => (methods.some((p) => p.key === m) ? m : (methods[0]?.key ?? '')));
      })
      .catch((err) => !cancelled && setDetailError(err.message));
    return () => {
      cancelled = true;
    };
  }, [chosenId, session?.token]);

  const current = detail && String(detail.id) === chosenId ? detail : null;
  const offered = current?.payment_methods ?? [];
  const chosen = offered.find((p) => p.key === method);
  const amountNum = Number(amount);

  function submit(e) {
    e.preventDefault();
    if (!current) return;
    if (!chosen) return setError('Please choose how you will pay.');
    if (!(amountNum >= 1)) return setError('Please enter an amount of at least D1.');
    setError('');
    setOpen(true);
  }

  return (
    <section className="donate-card" aria-labelledby={`${uid}-title`}>
      <h2 id={`${uid}-title`} className="donate-card-title">
        Donate now
      </h2>
      <p className="donate-card-lead">Choose a fund and give with mobile money. Your gift goes straight to its organizer.</p>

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
                      onChange={() => {
                        setMethod(m.key);
                        setError('');
                      }}
                    />
                    <MethodBadge method={m.key} size="sm" />
                    {m.label}
                  </label>
                );
              })}
            </div>
          </fieldset>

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

          {/* The owner's own number for the chosen method: never a platform number. */}
          <div className="donate-card-recipient" aria-live="polite">
            {detailError ? (
              <p className="field-error">{detailError}</p>
            ) : !current ? (
              <p className="muted small">Loading…</p>
            ) : offered.length === 0 ? (
              <p className="field-warning">This fund can't take donations right now: the organizer hasn't added a number.</p>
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

          <button type="submit" className="btn btn-primary btn-lg btn-block" disabled={!current || offered.length === 0}>
            Donate now
          </button>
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
            initialMethod={method}
            initialAmount={amountNum}
            onClose={() => setOpen(false)}
          />,
          document.body,
        )}
    </section>
  );
}
