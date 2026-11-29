import { useEffect, useState } from 'react';
import { getCampaigns } from '../api';
import FundCard from '../components/FundCard';
import FundImage from '../components/FundImage';
import Icon from '../components/Icon';
import MethodBadge from '../components/MethodBadge';
import { formatMoney } from '../lib';

const STEPS = [
  {
    icon: 'edit',
    title: 'Start your fund',
    text: 'Tell your story, set a goal and add a photo. It only takes a few minutes.',
  },
  {
    icon: 'share',
    title: 'Share with your people',
    text: 'Send your fund link on WhatsApp and to friends, family and neighbours.',
  },
  {
    icon: 'phone',
    title: 'Receive donations',
    text: 'Supporters give with Wave, AfriMoney or QMoney. Every gift is checked by our team.',
  },
];

const METHODS = ['wave', 'afrimoney', 'qmoney'];

export default function Home() {
  const [funds, setFunds] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getCampaigns()
      .then(setFunds)
      .catch(() => setFunds([]))
      .finally(() => setLoading(false));
  }, []);

  const featured = [...funds]
    .sort((a, b) => b.donations_count - a.donations_count || b.raised_amount - a.raised_amount)
    .slice(0, 3);
  const totalRaised = funds.reduce((s, f) => s + f.raised_amount, 0);
  const totalDonations = funds.reduce((s, f) => s + f.donations_count, 0);

  return (
    <>
      <section className="hero">
        <div className="container hero-inner">
          <div className="hero-copy">
            <p className="hero-kicker">
              <Icon name="heart" size={16} /> Giving made simple in The Gambia
            </p>
            <h1>Together, we lift each other up.</h1>
            <p className="hero-lead">
              Raise money for medical bills, school fees, family emergencies and community projects.
              Friends and neighbours can give in seconds with mobile money.
            </p>
            <div className="hero-actions">
              <a href="#/help" className="btn btn-primary btn-lg">
                Help Now
              </a>
              <a href="#/start" className="btn btn-outline btn-lg">
                Start a fund
              </a>
            </div>
            <div className="hero-methods">
              <span>Give with</span>
              {METHODS.map((m) => (
                <MethodBadge key={m} method={m} size="sm" />
              ))}
            </div>
          </div>

          <div className="hero-art" aria-hidden="true">
            <div className="hero-circle hero-circle-1">
              <FundImage fund={featured[0] ?? { id: 1 }} eager />
            </div>
            <div className="hero-circle hero-circle-2">
              <FundImage fund={featured[1] ?? { id: 2 }} eager />
            </div>
            <div className="hero-circle hero-circle-3">
              <FundImage fund={featured[2] ?? { id: 4 }} eager />
            </div>
            <div className="hero-bubble">
              <Icon name="heart" size={18} />
              <span>
                <strong>{formatMoney(totalRaised)}</strong> raised so far
              </span>
            </div>
          </div>
        </div>
      </section>

      {!loading && funds.length > 0 && (
        <section className="stats-strip">
          <div className="container stats-inner">
            <div>
              <strong>{formatMoney(totalRaised)}</strong>
              <span>raised by our community</span>
            </div>
            <div>
              <strong>{totalDonations}</strong>
              <span>{totalDonations === 1 ? 'donation' : 'donations'}</span>
            </div>
            <div>
              <strong>{funds.length}</strong>
              <span>{funds.length === 1 ? 'fund' : 'funds'} started</span>
            </div>
          </div>
        </section>
      )}

      <section className="section">
        <div className="container">
          <h2 className="section-title center">How it works</h2>
          <ol className="steps-grid">
            {STEPS.map((s, i) => (
              <li key={s.title} className="step-card">
                <div className="step-icon">
                  <Icon name={s.icon} size={26} />
                </div>
                <p className="step-num">Step {i + 1}</p>
                <h3>{s.title}</h3>
                <p>{s.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="section section-soft">
        <div className="container">
          <div className="section-head">
            <h2 className="section-title">Featured funds</h2>
            <a href="#/help" className="link-arrow">
              See all <Icon name="arrowRight" size={16} />
            </a>
          </div>

          {loading ? (
            <div className="fund-grid">
              {[1, 2, 3].map((i) => (
                <div key={i} className="fund-card skeleton" />
              ))}
            </div>
          ) : featured.length === 0 ? (
            <div className="empty-state">
              <p>No funds yet. Be the first to start one.</p>
              <a href="#/start" className="btn btn-primary">
                Start a fund
              </a>
            </div>
          ) : (
            <div className="fund-grid">
              {featured.map((f) => (
                <FundCard key={f.id} fund={f} />
              ))}
            </div>
          )}
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="cta-band">
            <div>
              <h2>Ready to make a difference?</h2>
              <p>Every dalasi counts. Find a fund and give today.</p>
            </div>
            <a href="#/help" className="btn btn-white btn-lg">
              Help Now
            </a>
          </div>
        </div>
      </section>
    </>
  );
}
