import { useEffect, useState } from 'react';
import { getMyDonations } from '../api';
import { endSession, useSession } from '../auth';
import { DONATION_STATUS, PaymentFacts } from '../components/DonationDetails';
import { formatDate, formatMoney } from '../lib';

const NOTE = {
  pending: 'The organizer will confirm it once they see the money in their wallet.',
  confirmed: 'Counted toward the fund’s total. Thank you!',
  rejected: 'The organizer could not find this payment. If you did pay, contact them or us with the transaction ID.',
};

/** Every gift the logged-in user made, with its status. */
export default function MyDonations() {
  const session = useSession();
  const token = session?.token;
  const [donations, setDonations] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    getMyDonations(token)
      .then((res) => !cancelled && setDonations(res))
      .catch((err) => {
        if (cancelled) return;
        if (err.status === 401) endSession();
        else setError(err.message);
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  if (!session) {
    return (
      <div className="section container narrow">
        <div className="card stack center">
          <h1 className="page-title">My donations</h1>
          <p className="muted">Log in to see the donations you have made.</p>
          <a href={`#/login?next=${encodeURIComponent('/my-donations')}`} className="btn btn-primary btn-block">
            Log in or create an account
          </a>
        </div>
      </div>
    );
  }

  const total = (donations ?? []).filter((d) => d.status === 'confirmed').reduce((sum, d) => sum + d.amount, 0);

  return (
    <div className="section container my-funds-page">
      <header className="page-head">
        <h1>My donations</h1>
        {donations?.length > 0 && (
          <p className="muted">
            {donations.length} {donations.length === 1 ? 'gift' : 'gifts'} · {formatMoney(total)} confirmed
          </p>
        )}
      </header>

      {error && <p className="alert alert-error" role="alert">{error}</p>}

      {!donations && !error && (
        <div className="stack">
          {[1, 2].map((i) => (
            <div key={i} className="card my-fund skeleton" />
          ))}
        </div>
      )}

      {donations?.length === 0 && (
        <div className="empty-state">
          <p>You haven't made a donation while logged in yet.</p>
          <a href="#/browse" className="btn btn-primary">
            Browse funds
          </a>
        </div>
      )}

      {donations?.length > 0 && (
        <ul className="stack my-donations">
          {donations.map((d) => (
            <li key={d.id} className="card my-donation">
              <div className="my-donation-head">
                <div>
                  <p className="donation-amount">
                    <strong>{formatMoney(d.amount)}</strong>{' '}
                    <span className="muted">to</span>{' '}
                    <a href={`#/fund/${d.campaign?.id}`}>{d.campaign?.title ?? 'a fund'}</a>
                  </p>
                  <p className="muted small">Given {formatDate(d.created_at)}</p>
                </div>
                <span className={`status status-${d.status}`}>{DONATION_STATUS[d.status] ?? d.status}</span>
              </div>
              <p className="muted small">{NOTE[d.status]}</p>
              <PaymentFacts donation={d} token={token} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
