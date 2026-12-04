import { useEffect, useState } from 'react';
import { getCampaign } from '../api';
import { useSession } from '../auth';
import Avatar from '../components/Avatar';
import DonateSheet from '../components/DonateSheet';
import FundImage from '../components/FundImage';
import Icon from '../components/Icon';
import MethodCard from '../components/MethodCard';
import ProgressBar from '../components/ProgressBar';
import ReportSheet from '../components/ReportSheet';
import ShareButtons from '../components/ShareButtons';
import { formatMoney, percentRaised, timeAgo } from '../lib';
import { categoryLabel } from '../site';

export default function Fund({ id }) {
  const session = useSession();
  const token = session?.token;
  const [fund, setFund] = useState(null);
  const [error, setError] = useState('');
  const [donating, setDonating] = useState(null); // null | { method }
  const [reporting, setReporting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setFund(null);
    setError('');
    getCampaign(id, token)
      .then((f) => {
        if (cancelled) return;
        setFund(f);
        document.title = `${f.title} · Crowdfund`;
      })
      .catch((err) => !cancelled && setError(err.status === 404 ? 'This fund could not be found.' : err.message));
    return () => {
      cancelled = true;
    };
  }, [id, token]);

  if (error) {
    return (
      <div className="section container">
        <div className="empty-state">
          <p>{error}</p>
          <a href="#/browse" className="btn btn-primary">
            See all funds
          </a>
        </div>
      </div>
    );
  }

  if (!fund) {
    return (
      <div className="section container" aria-busy="true">
        <div className="fund-layout">
          <div className="fund-main">
            <div className="fund-hero-image skeleton" />
          </div>
        </div>
      </div>
    );
  }

  const pct = percentRaised(fund);
  // Pending (waiting for approval) or hidden funds are only shown to their owner / admins, and can't take donations.
  const isLive = fund.status === 'active' || fund.status === 'completed';
  // Donors pay the owner's own numbers; with none saved, the fund can't take donations.
  const methods = fund.payment_methods ?? [];
  // "Pay with mobile money" = Modem Pay (test mode), when the site has it set up: the one main choice.
  const online = fund.online_payment ?? null;
  const canDonate = isLive && (methods.length > 0 || Boolean(online));
  // Back from Modem Pay's checkout: #/fund/12?payment=done|cancelled
  const paymentReturn = new URLSearchParams(window.location.hash.split('?')[1] ?? '').get('payment');
  const openDonate = (method = '') => canDonate && setDonating({ method });
  const organizer = fund.organizer_name || 'Fund organizer';

  return (
    <div className="fund-page">
      <div className="container section">
        <a href="#/browse" className="back-link">
          <Icon name="arrowLeft" size={16} /> All funds
        </a>

        {paymentReturn === 'done' && (
          <p className="alert alert-success" role="status">
            Thank you! Modem Pay is confirming your online payment. It counts toward this fund once Modem Pay tells us it
            succeeded{session ? ' (see My donations)' : ''}.
          </p>
        )}
        {paymentReturn === 'cancelled' && (
          <p className="alert alert-warning" role="status">
            The online payment was cancelled, so nothing was charged. You can try again or pay by mobile-money transfer.
          </p>
        )}

        {!isLive && (
          <div className={`notice ${fund.status === 'hidden' ? 'notice-danger' : 'notice-wait'}`} role="status">
            <strong>{fund.status === 'hidden' ? 'This fund is hidden.' : 'Waiting for approval.'}</strong>{' '}
            {fund.status === 'hidden'
              ? 'It is not shown on the site and cannot take donations.'
              : 'Only you can see this page for now. It will appear on the site, and can take donations, once our team approves it.'}
          </div>
        )}

        {isLive && !canDonate && (
          <div className="notice notice-wait" role="status">
            <strong>Not taking donations right now.</strong>{' '}
            {fund.is_owner ? (
              <>
                Donors pay straight to your mobile-money number, and none of your saved numbers can be used right now.{' '}
                <a href="#/account">Add your number in My account</a>.
              </>
            ) : (
              "The organizer hasn't added a mobile-money number for donations yet."
            )}
          </div>
        )}

        <div className="fund-layout">
          <div className="fund-photo-area">
            <FundImage fund={fund} className="fund-hero-image" eager full />
          </div>

          <div className="fund-title-area">
            <a href={`#/browse?category=${fund.category}`} className="category-tag">
              {categoryLabel(fund.category)}
            </a>
            <h1 className="fund-title">{fund.title}</h1>
            <div className="organizer">
              <Avatar name={organizer} size={48} />
              <p>
                <strong>{organizer}</strong> is organizing this fund
              </p>
            </div>
          </div>

          <aside className="donate-box" aria-label="Donate">
            <p className="donate-box-raised">
              <strong>{formatMoney(fund.raised_amount)}</strong> raised of {formatMoney(fund.goal_amount)} goal
            </p>
            <ProgressBar percent={pct} size="lg" />
            <p className="donate-box-count">
              {fund.donations_count} {fund.donations_count === 1 ? 'donation' : 'donations'} · {Math.floor(pct)}% of goal
            </p>

            {canDonate && online ? (
              <>
                {/* One main choice: Modem Pay (test mode), where the donor picks Wave, AfriMoney or QMoney. */}
                <button type="button" className="btn btn-primary btn-xl btn-block" onClick={() => openDonate(online.key)}>
                  Pay with mobile money
                </button>
                <p className="pay-main-hint">Choose Wave, AfriMoney or QMoney on Modem Pay's secure page.</p>
              </>
            ) : (
              <button type="button" className="btn btn-primary btn-xl btn-block" onClick={() => openDonate()} disabled={!canDonate}>
                {canDonate ? 'Donate now' : isLive ? 'Not taking donations' : 'Not open for donations yet'}
              </button>
            )}
            <ShareButtons fund={fund} />

            {canDonate && online && methods.length > 0 && (
              // Backup: send money yourself to the owner's own number; the owner confirms it. Closed by default.
              <details className="other-ways">
                <summary>Other ways to pay</summary>
                <p className="muted small">
                  Send the money yourself to {organizer}'s own number, then enter the transaction ID. It counts once they
                  confirm it arrived in their wallet.
                </p>
                <div className="other-ways-list">
                  {methods.map((m) => (
                    <button key={m.key} type="button" className="link-btn" onClick={() => openDonate(m.key)}>
                      Send to their {m.label} number
                    </button>
                  ))}
                </div>
              </details>
            )}

            {canDonate && !online && (
              <div className="pay-choices">
                <p className="pay-choices-label">Pay with</p>
                <div className="method-cards">
                  {methods.map((m) => (
                    <MethodCard key={m.key} method={m} onClick={() => openDonate(m.key)} />
                  ))}
                </div>
              </div>
            )}

            <div className="recent">
              <h2 className="recent-title">Recent donations</h2>
              {fund.recent_donations.length === 0 ? (
                <p className="muted small">No donations yet. Be the first to give!</p>
              ) : (
                <ul className="recent-list">
                  {fund.recent_donations.map((d) => (
                    <li key={d.id}>
                      <Avatar name={d.donor_name} anonymous={!d.donor_name} size={40} />
                      <div>
                        <p className="recent-name">{d.donor_name || 'Anonymous'}</p>
                        <p className="recent-meta">
                          <strong>{formatMoney(d.amount)}</strong> · {timeAgo(d.created_at)}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <p className="trust-note">
              <Icon name="shield" size={18} />
              Only confirmed donations count: online payments are confirmed by Modem Pay, and mobile-money transfers by the
              organizer once the money is in their wallet.
            </p>
          </aside>

          <div className="fund-story-area">
            <h2 className="story-title">Story</h2>
            <p className="story">{fund.description}</p>
            <p className="muted small">Created {timeAgo(fund.created_at)}</p>
            <div className="report-row" hidden={!isLive}>
              <button type="button" className="report-btn" onClick={() => setReporting(true)}>
                <Icon name="flag" size={16} />
                Report this fund
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="mobile-donate-bar" hidden={!canDonate}>
        <div className="mobile-donate-info">
          <strong>{formatMoney(fund.raised_amount)}</strong>
          <span>raised of {formatMoney(fund.goal_amount)}</span>
        </div>
        <button type="button" className="btn btn-primary btn-lg" onClick={() => openDonate(online ? online.key : '')}>
          {online ? 'Pay with mobile money' : 'Donate'}
        </button>
      </div>

      {reporting && <ReportSheet fund={fund} onClose={() => setReporting(false)} />}

      {donating && (
        <DonateSheet
          campaign={fund}
          methods={methods}
          online={isLive ? online : null}
          initialMethod={donating.method}
          onClose={() => setDonating(null)}
        />
      )}
    </div>
  );
}
