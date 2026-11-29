import { useEffect, useState } from 'react';
import { getCampaigns } from '../api';
import FundCard from '../components/FundCard';
import StartFundForm from '../components/StartFundForm';

export default function HelpNow({ startOpen = false }) {
  const [funds, setFunds] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    getCampaigns()
      .then(setFunds)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="section">
      <div className="container">
        <header className="page-head">
          <h1>Help Now</h1>
          <p>Every gift counts. Choose a fund below and make someone's day.</p>
        </header>

        <StartFundForm
          startOpen={startOpen}
          onCreated={(fund) => {
            window.location.hash = `#/fund/${fund.id}`;
          }}
        />

        <div className="section-head list-head">
          <h2 className="section-title">All funds</h2>
          {!loading && !error && <span className="muted">{funds.length} {funds.length === 1 ? 'fund' : 'funds'}</span>}
        </div>

        {error && <p className="alert alert-error" role="alert">Could not load funds. {error}</p>}

        {loading ? (
          <div className="fund-grid">
            {[1, 2, 3].map((i) => (
              <div key={i} className="fund-card skeleton" />
            ))}
          </div>
        ) : (
          !error &&
          (funds.length === 0 ? (
            <div className="empty-state">
              <p>No funds yet. Start the first one above.</p>
            </div>
          ) : (
            <div className="fund-grid">
              {funds.map((f) => (
                <FundCard key={f.id} fund={f} />
              ))}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
