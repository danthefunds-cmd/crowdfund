import { useEffect, useState } from 'react';
import { getIncomingDonations, reviewIncomingDonation } from '../api';
import { endSession } from '../auth';
import { formatDate, formatMoney } from '../lib';
import { DonationAmount, DonationHistory, PaymentFacts } from './DonationDetails';

/**
 * "Donations waiting for you": pending donations to the owner's funds, with
 * Confirm and Reject. Donors pay the owner's own wallet, so only the owner
 * can see whether the money really arrived.
 */
export default function WaitingDonations({ token, onReviewed }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);

  useEffect(() => {
    let cancelled = false;
    getIncomingDonations(token)
      .then((res) => !cancelled && setData(res))
      .catch((err) => {
        if (cancelled) return;
        if (err.status === 401) endSession();
        else setError(err.message);
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  async function review(d, action) {
    let note = null;
    if (action === 'reject') {
      note = window.prompt(
        `Reject ${formatMoney(d.amount)} (transaction ${d.transaction_id})?\n\nOptional: why? (e.g. "Not in my wallet")`,
        '',
      );
      if (note === null) return; // cancelled
    }
    setBusyId(d.id);
    setError('');
    try {
      await reviewIncomingDonation(token, d.id, action, note?.trim() || null);
      setData((x) => ({ ...x, donations: x.donations.filter((y) => y.id !== d.id), pending_count: x.pending_count - 1 }));
      onReviewed?.();
    } catch (err) {
      // 409: already confirmed or rejected elsewhere; drop it from the list.
      if (err.status === 409) setData((x) => ({ ...x, donations: x.donations.filter((y) => y.id !== d.id) }));
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  }

  if (!data && !error) return <div className="card waiting skeleton" aria-busy="true" />;
  const list = data?.donations ?? [];

  return (
    <section className="card waiting stack" aria-labelledby="waiting-title">
      <header className="waiting-head">
        <h2 id="waiting-title">Donations waiting for you</h2>
        {list.length > 0 && <span className="count-pill">{list.length}</span>}
      </header>

      <p className="alert alert-warning waiting-note">
        <strong>Confirm only after you see this payment in your wallet.</strong> Check that the transaction ID, amount
        and sender match. Only confirmed donations count toward your total.
      </p>

      {error && <p className="alert alert-error" role="alert">{error}</p>}

      {data && list.length === 0 && <p className="muted">Nothing is waiting. New donations to your funds will appear here.</p>}

      {list.length > 0 && (
        <ul className="waiting-list">
          {list.map((d) => (
            <li key={d.id} className="waiting-item">
              <div className="waiting-item-head">
                <DonationAmount donation={d} />
                <a href={`#/fund/${d.campaign?.id}`} className="muted small">
                  {d.campaign?.title}
                </a>
              </div>
              <PaymentFacts donation={d} token={token} recipientLabel="Your number" />
              <p className="muted small">Submitted {formatDate(d.created_at)}</p>
              <DonationHistory history={d.history} />
              <div className="row waiting-actions">
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => review(d, 'confirm')}
                  disabled={busyId === d.id}
                >
                  Confirm
                </button>
                <button
                  type="button"
                  className="btn btn-danger-outline"
                  onClick={() => review(d, 'reject')}
                  disabled={busyId === d.id}
                >
                  Reject
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
