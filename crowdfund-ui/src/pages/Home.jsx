import { useEffect, useState } from 'react';
import { getCampaigns, getStats } from '../api';
import DonateCard from '../components/DonateCard';
import FundCard from '../components/FundCard';
import HeroSlideshow from '../components/HeroSlideshow';
import Icon from '../components/Icon';
import MethodBadge from '../components/MethodBadge';
import { formatMoney } from '../lib';
import children1200 from '../assets/hero/children-1200.webp';
import children600 from '../assets/hero/children-600.webp';
import clinic1200 from '../assets/hero/clinic-1200.webp';
import clinic600 from '../assets/hero/clinic-600.webp';
import farm1200 from '../assets/hero/farm-1200.webp';
import farm600 from '../assets/hero/farm-600.webp';
import water1200 from '../assets/hero/water-1200.webp';
import water600 from '../assets/hero/water-600.webp';
import relief1200 from '../assets/hero/relief-1200.webp';
import relief600 from '../assets/hero/relief-600.webp';
import supplies1200 from '../assets/hero/supplies-1200.webp';
import supplies600 from '../assets/hero/supplies-600.webp';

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
    text: 'Supporters pay with mobile money through Modem Pay, and it is confirmed automatically. Gifts sent straight to your own number you confirm once they are in your wallet.',
  },
];

const METHODS = ['wave', 'afrimoney', 'qmoney'];

const ACTIONS = [
  { label: 'Start a fund', href: '#/start' },
  { label: 'Help Now', href: '#/browse', variant: 'outline' },
];

// Photos live in src/assets/hero, each at 1200px and 600px wide (make new ones with
// `php artisan images:webp`). Phones download the 600px one. imagePosition picks which
// part of the photo stays in view when cropped.
const photo = (large, small) => ({ image: large, srcSet: `${small} 600w, ${large} 1200w` });
const HERO_SLIDES = [
  {
    id: 'school',
    ...photo(children1200, children600),
    alt: 'A group of laughing children reaching toward the camera',
    imagePosition: 'center 40%',
    title: 'Help a child start school strong',
    text: 'Raise money for school fees, uniforms and books, and share it with the people who care.',
    actions: ACTIONS,
  },
  {
    id: 'health',
    ...photo(clinic1200, clinic600),
    alt: 'A health worker listening to a baby’s heartbeat while the mother holds the child',
    imagePosition: '60% 35%',
    title: 'Medical bills shouldn’t stand in the way of care',
    text: 'Start a fund for a hospital visit, medicine or an operation. Friends can give in seconds with mobile money.',
    actions: ACTIONS,
  },
  {
    id: 'farm',
    ...photo(farm1200, farm600),
    alt: 'Farmers working together in a maize field',
    imagePosition: 'center 78%',
    title: 'Back a farm through to harvest',
    text: 'Seeds, tools and fertiliser: bring your community together behind the season ahead.',
    actions: ACTIONS,
  },
  {
    id: 'water',
    ...photo(water1200, water600),
    alt: 'Clean water running from an outdoor tap into a child’s cupped hands',
    imagePosition: 'center 60%',
    title: 'Bring clean water closer to home',
    text: 'Raise money for a tap, a well or repairs for your compound or village.',
    actions: ACTIONS,
  },
  {
    id: 'relief',
    ...photo(relief1200, relief600),
    alt: 'Volunteers standing beside donated water and supplies',
    imagePosition: 'center 55%',
    title: 'When disaster strikes, neighbours step in',
    text: 'After a flood or a fire, a fund lets family and friends send help fast.',
    actions: ACTIONS,
  },
  {
    id: 'together',
    ...photo(supplies1200, supplies600),
    alt: 'A crowd of volunteers sorting boxes of donated food and water',
    imagePosition: 'center 52%',
    title: 'Small gifts add up to real help',
    text: 'Every dalasi counts. Share your fund on WhatsApp and watch the support grow.',
    actions: ACTIONS,
  },
];

// Category cards in "Help for every need". Keys match CATEGORIES in site.js.
const CAUSES = [
  { key: 'medical', icon: 'medical', title: 'Medical bills', text: 'Hospital visits, medicine and operations.' },
  { key: 'education', icon: 'book', title: 'School fees', text: 'Fees, uniforms and books for students.' },
  { key: 'emergency', icon: 'alert', title: 'Emergencies', text: 'Help after floods, fires and accidents.' },
  { key: 'community', icon: 'users', title: 'Community projects', text: 'Wells, mosques, clinics and more.' },
];

/** Green band with live totals from the database (GET /api/stats). Hidden if they can't be loaded. */
function StatsBand() {
  const [stats, setStats] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    getStats()
      .then((s) => {
        // Only show the band when the API returned the expected numbers.
        const ok = s && ['raised_total', 'donations_count', 'active_funds', 'goals_reached'].every((k) => Number.isFinite(s[k]));
        if (ok) setStats(s);
        else setFailed(true);
      })
      .catch(() => setFailed(true));
  }, []);

  if (failed) return null;
  const items = [
    { icon: 'heart', value: stats && formatMoney(stats.raised_total), label: 'raised by our community' },
    { icon: 'gift', value: stats?.donations_count.toLocaleString('en-GB'), label: stats?.donations_count === 1 ? 'donation' : 'donations' },
    { icon: 'flag', value: stats?.active_funds.toLocaleString('en-GB'), label: stats?.active_funds === 1 ? 'fund raising now' : 'funds raising now' },
    { icon: 'target', value: stats?.goals_reached.toLocaleString('en-GB'), label: stats?.goals_reached === 1 ? 'goal reached' : 'goals reached' },
  ];

  return (
    <section className="stats-band" aria-label="Crowdfund in numbers">
      <div className="container stats-band-grid">
        {items.map((it) => (
          <div key={it.icon} className="stats-band-item">
            <span className="stats-band-icon" aria-hidden="true">
              <Icon name={it.icon} size={26} />
            </span>
            <span>
              <strong>{it.value ?? '…'}</strong>
              <span>{stats ? it.label : 'Loading'}</span>
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}

export default function Home() {
  const [funds, setFunds] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getCampaigns()
      .then(setFunds)
      .catch(() => setFunds([]))
      .finally(() => setLoading(false));
  }, []);

  // Funds still raising, newest first (the API already sorts newest first).
  const current = funds.filter((f) => f.status === 'active');

  return (
    <>
      <h1 className="sr-only">Crowdfund: raise money and help each other across The Gambia</h1>

      <section className="container home-hero">
        <HeroSlideshow
          slides={HERO_SLIDES}
          interval={5000}
          label="Ways to raise money"
          footer={
            <div className="give-with">
              <span>Give with mobile money</span>
              {METHODS.map((m) => (
                <MethodBadge key={m} method={m} size="sm" />
              ))}
              {/* The badges are images hidden from screen readers, so name the methods here. */}
              <span className="sr-only">such as Wave, AfriMoney or QMoney, chosen on Modem Pay's page</span>
            </div>
          }
        />
        <DonateCard funds={current} loading={loading} />
      </section>

      <StatsBand />

      <section className="section">
        <div className="container">
          <div className="section-head">
            <h2 className="section-title">Current funds</h2>
            <a href="#/browse" className="link-arrow">
              See all <Icon name="arrowRight" size={16} />
            </a>
          </div>

          {loading ? (
            <div className="fund-grid">
              {[1, 2, 3].map((i) => (
                <div key={i} className="fund-card skeleton" />
              ))}
            </div>
          ) : current.length === 0 ? (
            <div className="empty-state">
              <p>No funds are raising money right now. Be the first to start one.</p>
              <a href="#/start" className="btn btn-primary">
                Start a fund
              </a>
            </div>
          ) : (
            <div className="fund-grid fund-grid-4">
              {current.slice(0, 8).map((f) => (
                <FundCard key={f.id} fund={f} />
              ))}
            </div>
          )}
        </div>
      </section>

      <section className="section section-soft">
        <div className="container causes">
          <div className="causes-intro">
            <h2 className="section-title">Help for every need</h2>
            <p>
              From hospital bills to school fees, people across The Gambia use Crowdfund to raise money from the people
              who care about them.
            </p>
            <a href="#/browse" className="btn btn-primary">
              Browse funds
            </a>
          </div>
          <div className="causes-grid">
            {CAUSES.map((c) => (
              <a key={c.key} href={`#/browse?category=${c.key}`} className="cause-card">
                <span className="cause-icon" aria-hidden="true">
                  <Icon name={c.icon} size={26} />
                </span>
                <h3>{c.title}</h3>
                <p>{c.text}</p>
                <span className="link-arrow">
                  See funds <Icon name="arrowRight" size={16} />
                </span>
              </a>
            ))}
          </div>
        </div>
      </section>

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
          <p className="center">
            <a href="#/how-it-works" className="link-arrow">
              More about how it works <Icon name="arrowRight" size={16} />
            </a>
          </p>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="cta-band">
            <div>
              <h2>Someone near you needs a hand</h2>
              <p>Start a fund in minutes, or give to one today. Every dalasi counts.</p>
            </div>
            <div className="cta-actions">
              <a href="#/start" className="btn btn-yellow btn-lg">
                Start a fund
              </a>
              <a href="#/browse" className="btn btn-ghost-white btn-lg">
                Browse funds
              </a>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
