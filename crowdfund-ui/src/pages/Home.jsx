import { useEffect, useState } from 'react';
import { getCampaigns } from '../api';
import FundCard from '../components/FundCard';
import HeroSlideshow from '../components/HeroSlideshow';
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

const ACTIONS = [
  { label: 'Start a fund', href: '#/start' },
  { label: 'Help Now', href: '#/browse', variant: 'outline' },
];

// Photos live in public/images/hero. imagePosition picks which part of the photo stays in view when cropped.
const HERO_SLIDES = [
  {
    id: 'school',
    image: '/images/hero/children.webp',
    alt: 'A group of laughing children reaching toward the camera',
    imagePosition: 'center 40%',
    title: 'Help a child start school strong',
    text: 'Raise money for school fees, uniforms and books, and share it with the people who care.',
    actions: ACTIONS,
  },
  {
    id: 'health',
    image: '/images/hero/clinic.webp',
    alt: 'A health worker listening to a baby’s heartbeat while the mother holds the child',
    imagePosition: '60% 35%',
    title: 'Medical bills shouldn’t stand in the way of care',
    text: 'Start a fund for a hospital visit, medicine or an operation. Friends can give in seconds with mobile money.',
    actions: ACTIONS,
  },
  {
    id: 'farm',
    image: '/images/hero/farm.webp',
    alt: 'Farmers working together in a maize field',
    imagePosition: 'center 78%',
    title: 'Back a farm through to harvest',
    text: 'Seeds, tools and fertiliser: bring your community together behind the season ahead.',
    actions: ACTIONS,
  },
  {
    id: 'water',
    image: '/images/hero/water.webp',
    alt: 'Clean water running from an outdoor tap into a child’s cupped hands',
    imagePosition: 'center 60%',
    title: 'Bring clean water closer to home',
    text: 'Raise money for a tap, a well or repairs for your compound or village.',
    actions: ACTIONS,
  },
  {
    id: 'relief',
    image: '/images/hero/relief.webp',
    alt: 'Volunteers standing beside donated water and supplies',
    imagePosition: 'center 55%',
    title: 'When disaster strikes, neighbours step in',
    text: 'After a flood or a fire, a fund lets family and friends send help fast.',
    actions: ACTIONS,
  },
  {
    id: 'together',
    image: '/images/hero/supplies.webp',
    alt: 'A crowd of volunteers sorting boxes of donated food and water',
    imagePosition: 'center 52%',
    title: 'Small gifts add up to real help',
    text: 'Every dalasi counts. Share your fund on WhatsApp and watch the support grow.',
    actions: ACTIONS,
  },
];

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
      <h1 className="sr-only">Crowdfund: raise money and help each other across The Gambia</h1>
      <div className="container slideshow-wrap">
        <HeroSlideshow
          slides={HERO_SLIDES}
          interval={5000}
          label="Ways to raise money"
          footer={
            <div className="give-with">
              <span>Give with</span>
              {METHODS.map((m) => (
                <MethodBadge key={m} method={m} size="sm" />
              ))}
              {/* The badges are images hidden from screen readers, so name the methods here. */}
              <span className="sr-only">Wave, AfriMoney or QMoney</span>
            </div>
          }
        />
      </div>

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
          <p className="center">
            <a href="#/how-it-works" className="link-arrow">
              More about how it works <Icon name="arrowRight" size={16} />
            </a>
          </p>
        </div>
      </section>

      <section className="section section-soft">
        <div className="container">
          <div className="section-head">
            <h2 className="section-title">Featured funds</h2>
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
            <a href="#/browse" className="btn btn-white btn-lg">
              Browse funds
            </a>
          </div>
        </div>
      </section>
    </>
  );
}
