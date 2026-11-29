import { useState } from 'react';
import { donate } from '../api';
import { useSession } from '../auth';
import { copyText, formatMoney } from '../lib';
import MethodBadge from './MethodBadge';
import { MethodCardContent } from './MethodCard';
import Sheet from './Sheet';

const QUICK_AMOUNTS = [100, 250, 500, 1000];
const TIP_AMOUNTS = [0, 25, 50, 100];

/** One "send money here" box: number, account name, copy button, transaction ID field. */
function PayBlock({ step, title, method, number, accountName, label, value, onChange, inputId }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    if (await copyText(number)) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  }

  return (
    <section className="pay-box">
      <div className="pay-box-top">
        {step ? <span className="pay-step">{step}</span> : <MethodBadge method={method.key} size="lg" />}
        <p className="pay-box-title">{title}</p>
      </div>
      <div className="pay-number">
        <span>{number}</span>
        <button type="button" className="btn btn-small" onClick={copy}>
          {copied ? 'Copied ✓' : 'Copy'}
        </button>
      </div>
      <p className="pay-meta">
        <MethodBadge method={method.key} size="sm" />
        {method.label}
        {accountName && (
          <>
            {' · '}Name: <strong>{accountName}</strong>
          </>
        )}
      </p>
      <label className="field" htmlFor={inputId}>
        {label}
        <input
          id={inputId}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          required
          maxLength={100}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          placeholder="e.g. T240512.1234.A56789"
          className="mono"
        />
      </label>
    </section>
  );
}

export default function DonateSheet({ campaign, methods, onClose, initialMethod = '', initialAmount = '' }) {
  const session = useSession();
  const [step, setStep] = useState('details'); // details -> pay -> done
  const [amount, setAmount] = useState(initialAmount ? String(initialAmount) : '');
  const [methodKey, setMethodKey] = useState(initialMethod);
  const [tipChoice, setTipChoice] = useState(0); // a number, or 'custom'
  const [customTip, setCustomTip] = useState('');
  const [donorName, setDonorName] = useState('');
  const [transactionId, setTransactionId] = useState('');
  const [tipTransactionId, setTipTransactionId] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const method = methods.find((m) => m.key === methodKey);
  const amountNum = Number(amount);
  const tipsAvailable = Boolean(method?.tip_number);
  const showTip = tipsAvailable && amountNum >= 1;
  const tip = !showTip ? 0 : tipChoice === 'custom' ? Number(customTip) || 0 : tipChoice;
  const hasTip = tip > 0;

  const clearError = (fn) => (value) => {
    fn(value);
    setError('');
  };
  const pickAmount = clearError(setAmount);
  const pickMethod = clearError(setMethodKey);
  const pickTip = clearError(setTipChoice);

  function goToPay(e) {
    e.preventDefault();
    if (!(amountNum >= 1)) return setError('Please enter an amount of at least D1.');
    if (!method) return setError('Please choose how you will pay.');
    if (tipChoice === 'custom' && customTip !== '' && tip > 0 && tip < 1) {
      return setError('A tip must be at least D1, or choose D0.');
    }
    setError('');
    setStep('pay');
  }

  async function submit(e) {
    e.preventDefault();
    if (hasTip && tipTransactionId.trim() === transactionId.trim()) {
      return setError('The tip is a separate payment, so it needs its own transaction ID.');
    }
    setSaving(true);
    setError('');
    try {
      await donate(campaign.id, {
        amount: amountNum,
        payment_method: method.key,
        transaction_id: transactionId.trim(),
        donor_name: donorName.trim() || null,
        tip_amount: hasTip ? tip : 0,
        tip_transaction_id: hasTip ? tipTransactionId.trim() : null,
      }, session?.token);
      setStep('done');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Sheet title={step === 'done' ? 'Thank you!' : 'Donate'} onClose={onClose}>
      {step !== 'done' && (
        <p className="sheet-sub">
          You're supporting <strong>{campaign.title}</strong>
        </p>
      )}
      {step !== 'done' && (
        <ol className="steps" aria-label="Progress">
          <li className={step === 'details' ? 'active' : 'complete'}>Amount</li>
          <li className={step === 'pay' ? 'active' : ''}>Pay</li>
        </ol>
      )}

      {step === 'details' && (
        <form onSubmit={goToPay} className="stack">
          <fieldset>
            <legend>How much?</legend>
            <div className="chips">
              {QUICK_AMOUNTS.map((a) => (
                <button
                  type="button"
                  key={a}
                  className={`chip ${amountNum === a ? 'selected' : ''}`}
                  aria-pressed={amountNum === a}
                  onClick={() => pickAmount(String(a))}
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
                aria-label="Amount in Dalasi"
                value={amount}
                onChange={(e) => pickAmount(e.target.value)}
              />
            </div>
          </fieldset>

          <fieldset>
            <legend>Pay with</legend>
            <div className="method-cards">
              {methods.map((m) => (
                <label key={m.key} className={`method-card ${methodKey === m.key ? 'selected' : ''}`}>
                  <input
                    type="radio"
                    name="method"
                    value={m.key}
                    checked={methodKey === m.key}
                    onChange={() => pickMethod(m.key)}
                  />
                  <MethodCardContent method={m} selected={methodKey === m.key} />
                </label>
              ))}
            </div>
          </fieldset>

          {showTip && (
            <fieldset className="tip-box">
              <legend>
                Add a tip for Crowdfund <span className="optional">(optional)</span>
              </legend>
              <p className="tip-help">
                Tips help keep Crowdfund running. A tip is a separate payment and never comes out of your
                donation.
              </p>
              <div className="chips chips-5">
                {TIP_AMOUNTS.map((t) => (
                  <button
                    type="button"
                    key={t}
                    className={`chip ${tipChoice === t ? 'selected' : ''}`}
                    aria-pressed={tipChoice === t}
                    onClick={() => pickTip(t)}
                  >
                    {formatMoney(t)}
                  </button>
                ))}
                <button
                  type="button"
                  className={`chip ${tipChoice === 'custom' ? 'selected' : ''}`}
                  aria-pressed={tipChoice === 'custom'}
                  onClick={() => pickTip('custom')}
                >
                  Other
                </button>
              </div>
              {tipChoice === 'custom' && (
                <div className="money-input">
                  <span aria-hidden="true">D</span>
                  <input
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="0.01"
                    placeholder="Tip amount"
                    aria-label="Tip amount in Dalasi"
                    value={customTip}
                    onChange={(e) => clearError(setCustomTip)(e.target.value)}
                    autoFocus
                  />
                </div>
              )}
            </fieldset>
          )}

          <label className="field">
            <span>
              Your name <span className="optional">(optional)</span>
            </span>
            <input
              value={donorName}
              onChange={(e) => setDonorName(e.target.value)}
              maxLength={255}
              autoComplete="name"
              placeholder="Leave empty to give anonymously"
            />
          </label>

          {error && <p className="alert alert-error" role="alert">{error}</p>}

          <button type="submit" className="btn btn-primary btn-block btn-lg">
            Continue
            {amountNum >= 1 ? ` with ${formatMoney(amountNum)}` : ''}
            {hasTip ? ` + ${formatMoney(tip)} tip` : ''}
          </button>
        </form>
      )}

      {step === 'pay' && method && (
        <form onSubmit={submit} className="stack">
          {method.number ? (
            <>
              <p className="pay-intro">
                Your donation goes straight to the fund owner's own {method.label} number.{' '}
                {hasTip
                  ? `Make two separate ${method.label} transfers, then enter the transaction ID from each confirmation message.`
                  : `Send the money with ${method.label}, then enter the transaction ID from the confirmation message.`}
              </p>

              <PayBlock
                step={hasTip ? '1' : null}
                title={
                  <>
                    Send <strong>{formatMoney(amountNum)}</strong> to {method.account_name || 'the organizer'}
                  </>
                }
                method={method}
                number={method.number}
                accountName={method.account_name}
                label={`Transaction ID for ${formatMoney(amountNum)}`}
                value={transactionId}
                onChange={setTransactionId}
                inputId="donation-txn"
              />

              {hasTip && (
                <PayBlock
                  step="2"
                  title={
                    <>
                      Send <strong>{formatMoney(tip)}</strong> tip to Crowdfund
                    </>
                  }
                  method={method}
                  number={method.tip_number}
                  accountName={method.tip_account_name}
                  label={`Transaction ID for ${formatMoney(tip)} tip`}
                  value={tipTransactionId}
                  onChange={setTipTransactionId}
                  inputId="tip-txn"
                />
              )}
            </>
          ) : (
            <p className="alert alert-error">
              {method.label} isn't available for this fund. Please go back and choose another method.
            </p>
          )}

          {error && <p className="alert alert-error" role="alert">{error}</p>}

          <div className="row">
            <button type="button" className="btn btn-ghost" onClick={() => setStep('details')} disabled={saving}>
              Back
            </button>
            <button type="submit" className="btn btn-primary grow" disabled={saving || !method.number}>
              {saving ? 'Sending…' : "I've paid. Submit"}
            </button>
          </div>
        </form>
      )}

      {step === 'done' && (
        <div className="done stack">
          <div className="done-icon" aria-hidden="true">✓</div>
          <p className="done-title">
            {donorName.trim() ? `Thank you, ${donorName.trim()}!` : 'Your donation was received.'}
          </p>
          <p className="muted">
            Your donation of <strong>{formatMoney(amountNum)}</strong>
            {hasTip && (
              <>
                {' '}
                and your <strong>{formatMoney(tip)}</strong> tip
              </>
            )}{' '}
            via {method.label} {hasTip ? 'are' : 'is'} <strong>pending</strong>. The donation will be added to the
            total once our team has checked the payment.
          </p>
          <button type="button" className="btn btn-primary btn-block" onClick={onClose}>
            Done
          </button>
        </div>
      )}
    </Sheet>
  );
}
