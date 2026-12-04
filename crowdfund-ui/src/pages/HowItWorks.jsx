import Icon from '../components/Icon';
import InfoPage from '../components/InfoPage';

const ORGANIZER_STEPS = [
  {
    icon: 'users',
    title: 'Create your account',
    text: 'Sign up for free and add your Wave, AfriMoney or QMoney number in My account. Donations are sent straight to this number.',
  },
  {
    icon: 'edit',
    title: 'Start your fund',
    text: 'Choose a category, tell your story, set a goal and add a photo. It only takes a few minutes.',
  },
  {
    icon: 'shield',
    title: 'We check it',
    text: 'Our team looks at every new fund before it appears on the site. You can see its status in My funds.',
  },
  {
    icon: 'share',
    title: 'Share and receive',
    text: 'Send your fund link on WhatsApp and to friends and family. Their gifts go straight to your mobile-money number.',
  },
];

const DONOR_STEPS = [
  {
    icon: 'search',
    title: 'Find a fund',
    text: 'Browse funds by category or search for a name. Read the story and see how much has been raised.',
  },
  {
    icon: 'heart',
    title: 'Choose an amount',
    text: 'Pick how much to give and how to pay. You can give your name or stay anonymous. No account needed.',
  },
  {
    icon: 'phone',
    title: 'Pay',
    text: "Pay online with Modem Pay: you go to Modem Pay's page and come straight back. Or send mobile money to the organizer's number shown, then enter the transaction ID, your number and the time you paid.",
  },
  {
    icon: 'check',
    title: 'It is confirmed',
    text: "Modem Pay confirms an online payment automatically; for a transfer, the organizer checks their wallet and confirms it. Then it is added to the fund's total.",
  },
];

function Steps({ steps }) {
  return (
    <ol className="steps-grid steps-grid-4">
      {steps.map((s, i) => (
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
  );
}

export default function HowItWorks() {
  return (
    <InfoPage
      wide
      title="How it works"
      intro="Crowdfund helps people in The Gambia raise money from friends, family and neighbours, paid with mobile money."
    >
      <section className="info-section">
        <h2>Starting a fund</h2>
        <Steps steps={ORGANIZER_STEPS} />
      </section>

      <section className="info-section">
        <h2>Giving to a fund</h2>
        <Steps steps={DONOR_STEPS} />
      </section>

      <section className="info-section info-cards">
        <div className="card">
          <h3>Two ways to pay</h3>
          <p>
            Online with Modem Pay, recorded for the fund and paid out to the organizer, or by mobile money straight to the
            organizer's own Wave, AfriMoney or QMoney number. Online payment is in test mode for now: no real money is taken
            and payouts are simulated.
          </p>
        </div>
        <div className="card">
          <h3>Free to use</h3>
          <p>
            Starting a fund and giving are free. Your mobile-money service may charge its usual transfer fee. Donors can
            add an optional tip to help keep Crowdfund running.
          </p>
        </div>
        <div className="card">
          <h3>Checked by people</h3>
          <p>
            Every fund is checked before it goes live, and every donation is confirmed before it counts: by Modem Pay for
            online payments, by the organizer for transfers. Anyone can report a fund that looks wrong.
          </p>
        </div>
      </section>

      <div className="cta-band">
        <div>
          <h2>Ready to begin?</h2>
          <p>Start a fund in minutes, or find someone to help today.</p>
        </div>
        <div className="cta-actions">
          <a href="#/start" className="btn btn-white btn-lg">
            Start a fund
          </a>
          <a href="#/browse" className="btn btn-ghost-white btn-lg">
            Browse funds
          </a>
        </div>
      </div>
    </InfoPage>
  );
}
