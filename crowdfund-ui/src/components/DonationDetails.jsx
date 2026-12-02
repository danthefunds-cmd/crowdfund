import { useEffect, useState } from 'react';
import { getScreenshotUrl } from '../api';
import { copyText, formatDate, formatMoney } from '../lib';
import MethodBadge from './MethodBadge';

export const DONATION_STATUS = {
  pending: 'Waiting for confirmation',
  confirmed: 'Confirmed',
  rejected: 'Rejected',
};

const ACTOR = { donor: 'donor', owner: 'fund owner', admin: 'admin', system: 'system' };

/** "Show screenshot" button that loads the private image with the login token. */
export function ScreenshotButton({ token, donationId }) {
  const [url, setUrl] = useState(null);
  const [state, setState] = useState('idle'); // idle | loading | shown | error

  useEffect(() => () => url && URL.revokeObjectURL(url), [url]);

  async function show() {
    if (url) return setState(state === 'shown' ? 'idle' : 'shown');
    setState('loading');
    try {
      setUrl(await getScreenshotUrl(token, donationId));
      setState('shown');
    } catch {
      setState('error');
    }
  }

  return (
    <div className="screenshot">
      <button type="button" className="link-btn" onClick={show} aria-expanded={state === 'shown'}>
        {state === 'loading' ? 'Loading screenshot…' : state === 'shown' ? 'Hide screenshot' : 'Show screenshot'}
      </button>
      {state === 'error' && <span className="field-error"> Could not load the screenshot.</span>}
      {state === 'shown' && url && <img src={url} alt="Payment screenshot sent by the donor" className="screenshot-img" />}
    </div>
  );
}

/** The facts needed to find a payment in a wallet. */
export function PaymentFacts({ donation: d, token, recipientLabel = 'Paid to' }) {
  return (
    <dl className="payment-facts">
      <div>
        <dt>Transaction ID</dt>
        <dd>
          <code>{d.transaction_id ?? '—'}</code>
          {d.transaction_id && (
            <button type="button" className="link-btn" onClick={() => copyText(d.transaction_id)}>
              Copy
            </button>
          )}
        </dd>
      </div>
      <div>
        <dt>Method</dt>
        <dd className="payment-method">
          <MethodBadge method={d.payment_method} size="sm" />
          {d.payment_method_label}
        </dd>
      </div>
      <div>
        <dt>Sent from</dt>
        <dd>{d.sender_number ?? '—'}</dd>
      </div>
      <div>
        <dt>{recipientLabel}</dt>
        <dd>{d.recipient_number ?? '—'}</dd>
      </div>
      <div>
        <dt>Paid at</dt>
        <dd>{d.paid_at ? formatDate(d.paid_at) : '—'}</dd>
      </div>
      {d.has_screenshot && token && (
        <div className="payment-facts-wide">
          <dt className="sr-only">Screenshot</dt>
          <dd>
            <ScreenshotButton token={token} donationId={d.id} />
          </dd>
        </div>
      )}
    </dl>
  );
}

/** Who changed the status, and when. */
export function DonationHistory({ history }) {
  if (!history?.length) return null;
  return (
    <details className="donation-history">
      <summary>History</summary>
      <ol>
        {history.map((h, i) => (
          <li key={i}>
            <time dateTime={h.at}>{formatDate(h.at)}</time>{' '}
            {h.from ? `${DONATION_STATUS[h.from] ?? h.from} → ` : 'Submitted: '}
            <strong>{DONATION_STATUS[h.to] ?? h.to}</strong>
            {' · '}
            {h.by ?? 'guest'} ({ACTOR[h.actor] ?? h.actor})
            {h.note && <span className="muted"> · “{h.note}”</span>}
          </li>
        ))}
      </ol>
    </details>
  );
}

export function DonationAmount({ donation: d }) {
  return (
    <p className="donation-amount">
      <strong>{formatMoney(d.amount)}</strong>
      <span className="muted"> from {d.donor_name || 'Anonymous'}</span>
    </p>
  );
}
