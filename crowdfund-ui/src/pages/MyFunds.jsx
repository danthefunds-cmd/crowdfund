import { useEffect, useState } from 'react';
import { getMyFunds } from '../api';
import { endSession, useSession } from '../auth';
import FundImage from '../components/FundImage';
import ProgressBar from '../components/ProgressBar';
import WaitingDonations from '../components/WaitingDonations';
import { formatDay, formatMoney, percentRaised } from '../lib';

const STATUS = {
  pending: { label: 'Waiting for approval', note: 'An admin will check your fund before it goes public.' },
  active: { label: 'Live', note: null },
  completed: { label: 'Goal reached', note: null },
  hidden: { label: 'Hidden', note: 'An admin has hidden this fund. Donors can no longer see it.' },
};

function MyFundRow({ fund }) {
  const status = STATUS[fund.status] ?? { label: fund.status, note: null };
  return (
    <a href={`#/fund/${fund.id}`} className="card my-fund">
      <FundImage fund={fund} className="my-fund-image" />
      <div className="my-fund-body">
        <div className="my-fund-head">
          <h2 className="my-fund-title">{fund.title}</h2>
          <span className={`status status-fund-${fund.status}`}>{status.label}</span>
        </div>
        <p className="muted small">Started {formatDay(fund.created_at)}</p>
        <ProgressBar percent={percentRaised(fund)} size="sm" />
        <p className="my-fund-raised">
          <strong>{formatMoney(fund.raised_amount)} raised</strong> of {formatMoney(fund.goal_amount)} ·{' '}
          {fund.donations_count} {fund.donations_count === 1 ? 'donation' : 'donations'}
        </p>
        {fund.pending_donations_count > 0 && (
          <p className="muted small">
            {fund.pending_donations_count} more {fund.pending_donations_count === 1 ? 'donation is' : 'donations are'}{' '}
            waiting for you to confirm.
          </p>
        )}
        {fund.online && (fund.online.collected_online > 0 || fund.online.paid_out > 0) && (
          <p className="my-fund-online small">
            Online (Modem Pay): {formatMoney(fund.online.collected_online)} collected ·{' '}
            {formatMoney(fund.online.paid_out)} paid out to you · <strong>{formatMoney(fund.online.balance)} balance</strong>
          </p>
        )}
        {status.note && <p className="muted small">{status.note}</p>}
      </div>
    </a>
  );
}

export default function MyFunds() {
  const session = useSession();
  const token = session?.token;
  const [funds, setFunds] = useState(null);
  const [error, setError] = useState('');
  const [reloads, setReloads] = useState(0); // bumped after a donation is confirmed, to refresh totals

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    getMyFunds(token)
      .then((res) => !cancelled && setFunds(res))
      .catch((err) => {
        if (cancelled) return;
        if (err.status === 401) endSession();
        else setError(err.message);
      });
    return () => {
      cancelled = true;
    };
  }, [token, reloads]);

  if (!session) {
    return (
      <div className="section container narrow">
        <div className="card stack center">
          <h1 className="page-title">My funds</h1>
          <p className="muted">Log in to see the funds you have started.</p>
          <a href={`#/login?next=${encodeURIComponent('/my-funds')}`} className="btn btn-primary btn-block">
            Log in or create an account
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="section container my-funds-page">
      <header className="page-head my-funds-head">
        <h1>My funds</h1>
        <a href="#/start" className="btn btn-primary btn-small">
          Start a fund
        </a>
      </header>

      {funds?.length > 0 && <WaitingDonations token={token} onReviewed={() => setReloads((n) => n + 1)} />}

      {error && <p className="alert alert-error" role="alert">{error}</p>}

      {!funds && !error && (
        <div className="stack">
          {[1, 2].map((i) => (
            <div key={i} className="card my-fund skeleton" />
          ))}
        </div>
      )}

      {funds?.length === 0 && (
        <div className="empty-state">
          <p>You haven't started a fund yet.</p>
          <a href="#/start" className="btn btn-primary">
            Start a fund
          </a>
        </div>
      )}

      {funds?.length > 0 && (
        <div className="stack">
          {funds.map((f) => (
            <MyFundRow key={f.id} fund={f} />
          ))}
        </div>
      )}
    </div>
  );
}
