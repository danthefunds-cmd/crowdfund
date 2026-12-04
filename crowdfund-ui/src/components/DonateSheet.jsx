import { useState } from 'react';
import { donate, donateOnline } from '../api';
import { useSession } from '../auth';
import { copyText, formatMoney, gambianMobile, shrinkImage } from '../lib';
import MethodBadge from './MethodBadge';
import { MethodCardContent } from './MethodCard';
import PhoneField from './PhoneField';
import Sheet from './Sheet';

const SCREENSHOT_MAX_MB = 2;

/** "2026-11-30T14:05" in local time, for <input type="datetime-local">. */
function localDateTime(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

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

export default function DonateSheet({ campaign, methods: walletMethods, online = null, onClose, initialMethod = '', initialAmount = '' }) {
  // "Pay with mobile money" (Modem Pay, test mode) is the one main choice when available: the donor picks Wave,
  // AfriMoney or QMoney on Modem Pay's page. Paying the owner's own number is a backup under "Other ways to pay".
  const methods = online ? [{ ...online, label: 'Pay with mobile money' }, ...walletMethods] : walletMethods;
  const session = useSession();
  const [step, setStep] = useState('details'); // details -> pay -> done
  const [amount, setAmount] = useState(initialAmount ? String(initialAmount) : '');
  const [methodKey, setMethodKey] = useState(initialMethod || online?.key || '');
  // "Other ways to pay" starts closed, unless the sheet was opened for one of the owner's numbers.
  const [otherOpen, setOtherOpen] = useState(Boolean(online && initialMethod && initialMethod !== online.key));
  const [tipChoice, setTipChoice] = useState(0); // a number, or 'custom'
  const [customTip, setCustomTip] = useState('');
  const [donorName, setDonorName] = useState('');
  const [transactionId, setTransactionId] = useState('');
  const [tipTransactionId, setTipTransactionId] = useState('');
  const [senderNumber, setSenderNumber] = useState('');
  const [paidAt, setPaidAt] = useState(() => localDateTime());
  const [screenshot, setScreenshot] = useState(null);
  const [showErrors, setShowErrors] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const method = methods.find((m) => m.key === methodKey);
  const isOnline = Boolean(online) && methodKey === online.key;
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
    if (isOnline && amountNum < online.min_amount) {
      return setError(`Online payments must be at least ${formatMoney(online.min_amount)}.`);
    }
    if (tipChoice === 'custom' && customTip !== '' && tip > 0 && tip < 1) {
      return setError('A tip must be at least D1, or choose D0.');
    }
    setError('');
    if (isOnline) return payOnline(); // straight to Modem Pay's page: the donor never sees a wallet number
    setStep('pay');
  }

  function pickScreenshot(file) {
    setError('');
    if (file && !/^image\/(jpeg|png|webp)$/.test(file.type)) {
      setScreenshot(null);
      return setError('The screenshot must be a JPG, PNG or WebP image.');
    }
    setScreenshot(file ?? null);
  }

  async function payOnline() {
    setSaving(true);
    setError('');
    try {
      const res = await donateOnline(campaign.id, { amount: amountNum, donor_name: donorName.trim() || null }, session?.token);
      window.location.assign(res.payment_link); // Modem Pay's checkout; it sends the donor back to this fund
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  }

  async function submit(e) {
    e.preventDefault();
    setShowErrors(true);
    if (hasTip && tipTransactionId.trim() === transactionId.trim()) {
      return setError('The tip is a separate payment, so it needs its own transaction ID.');
    }
    const sender = gambianMobile(senderNumber, method.networks ?? null);
    if (!senderNumber.trim()) return setError('Enter the wallet number you paid from.');
    if (sender.error) return setError(sender.error);
    const paidDate = new Date(paidAt);
    if (!paidAt || Number.isNaN(paidDate.getTime())) return setError('Enter when you made the payment.');
    if (paidDate.getTime() > Date.now() + 10 * 60 * 1000) return setError("The payment time can't be in the future.");

    setSaving(true);
    setError('');
    try {
      const fields = {
        amount: amountNum,
        payment_method: method.key,
        transaction_id: transactionId.trim(),
        sender_number: sender.number,
        paid_at: paidDate.toISOString(),
        donor_name: donorName.trim() || null,
        tip_amount: hasTip ? tip : 0,
        tip_transaction_id: hasTip ? tipTransactionId.trim() : null,
      };
      let body = fields;
      if (screenshot) {
        // Shrunk in the browser first: quicker on mobile data and under the 2 MB limit.
        const small = await shrinkImage(screenshot, 1080);
        if (small.size > SCREENSHOT_MAX_MB * 1024 * 1024) {
          throw new Error(`The screenshot must be smaller than ${SCREENSHOT_MAX_MB} MB.`);
        }
        body = new FormData();
        for (const [k, v] of Object.entries(fields)) if (v !== null) body.append(k, v);
        body.append('screenshot', small);
      }
      await donate(campaign.id, body, session?.token);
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

          {!online && (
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
          )}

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

          {online && walletMethods.length > 0 && (
            <details className="other-ways" open={otherOpen} onToggle={(e) => setOtherOpen(e.currentTarget.open)}>
              <summary>Other ways to pay</summary>
              <p className="muted small">
                Send the money yourself to the organizer's own number, then enter the transaction ID. It counts once
                they confirm it arrived in their wallet.
              </p>
              <div className="method-cards">
                {walletMethods.map((m) => (
                  <label key={m.key} className={`method-card ${methodKey === m.key ? 'selected' : ''}`}>
                    <input type="radio" name="method" value={m.key} checked={methodKey === m.key} onChange={() => pickMethod(m.key)} />
                    <MethodCardContent method={m} selected={methodKey === m.key} />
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

          {isOnline && (
            <p className="alert alert-info online-note">
              You'll choose Wave, AfriMoney or QMoney on Modem Pay's secure page, then come straight back here. It's
              confirmed automatically once Modem Pay tells us the payment succeeded.
              {online.test_mode && (
                <>
                  {' '}
                  <strong>Test mode:</strong> no real money is taken.
                </>
              )}
            </p>
          )}

          {error && <p className="alert alert-error" role="alert">{error}</p>}

          <button type="submit" className="btn btn-primary btn-block btn-lg" disabled={saving}>
            {isOnline
              ? saving
                ? 'Opening Modem Pay…'
                : `Pay${amountNum >= 1 ? ` ${formatMoney(amountNum)}` : ''} with mobile money`
              : `Continue${amountNum >= 1 ? ` with ${formatMoney(amountNum)}` : ''}${hasTip ? ` + ${formatMoney(tip)} tip` : ''}`}
          </button>
        </form>
      )}

      {step === 'pay' && method && !isOnline && (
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

          {method.number && (
            <section className="pay-details stack">
              <p className="pay-details-title">Your payment</p>
              <PhoneField
                label={`${method.label} number you paid from`}
                value={senderNumber}
                onChange={(v) => {
                  setSenderNumber(v);
                  setError('');
                }}
                networks={method.networks ?? null}
                showError={showErrors}
              />
              <label className="field">
                When did you pay?
                <input
                  type="datetime-local"
                  value={paidAt}
                  onChange={(e) => {
                    setPaidAt(e.target.value);
                    setError('');
                  }}
                  required
                />
              </label>
              <div className="field">
                <label htmlFor="donation-screenshot">
                  Screenshot of the payment <span className="optional">(optional)</span>
                </label>
                <input
                  id="donation-screenshot"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => pickScreenshot(e.target.files?.[0])}
                />
                <p className="muted small">
                  Helps the organizer find your payment. Only they, you and our team can see it.
                </p>
              </div>
            </section>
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
            via {method.label} {hasTip ? 'are' : 'is'} <strong>pending</strong>. It is added to the fund's total
            once {method.account_name || 'the organizer'} sees the money in their {method.label} wallet and confirms it.
          </p>
          {session ? (
            <a href="#/my-donations" className="btn btn-outline btn-block" onClick={onClose}>
              See it in My donations
            </a>
          ) : (
            <p className="muted small">Log in next time you give to follow your donations in My donations.</p>
          )}
          <button type="button" className="btn btn-primary btn-block" onClick={onClose}>
            Done
          </button>
        </div>
      )}
    </Sheet>
  );
}
