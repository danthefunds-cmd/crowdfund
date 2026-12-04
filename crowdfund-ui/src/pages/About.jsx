import InfoPage from '../components/InfoPage';

const VALUES = [
  {
    title: 'Simple',
    text: 'Anyone with a phone can start a fund or give. No bank account and no card needed: just mobile money.',
  },
  {
    title: 'Honest',
    text: 'Every fund is checked before it goes live, every donation is confirmed before it counts (automatically by Modem Pay, or by the organizer for money sent straight to their own number), and anyone can report a fund.',
  },
  {
    title: 'Direct',
    text: "Pay with mobile money through Modem Pay; the money is paid out to the organizer. We don't take a cut.",
  },
];

export default function About() {
  return (
    <InfoPage title="About Crowdfund" intro="Helping each other is part of life in The Gambia. We make it easier to do online.">
      <section className="info-section prose">
        <h2>Why we exist</h2>
        <p>
          When someone needs help with a hospital bill, school fees, a funeral or a community project, people come
          together. Often that happens by passing a phone around or collecting cash by hand, which is hard to do when
          family and friends live far apart.
        </p>
        <p>
          Crowdfund gives each cause its own page with a story, a goal and a clear way to give. Supporters at home and
          abroad can send money with the mobile money they already use, and everyone can see how much has been raised.
        </p>
      </section>

      <section className="info-section">
        <h2>What we believe</h2>
        <div className="info-cards">
          {VALUES.map((v) => (
            <div key={v.title} className="card">
              <h3>{v.title}</h3>
              <p>{v.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="info-section prose">
        <h2>How we keep it safe</h2>
        <ul>
          <li>New funds are checked by our team before anyone can see them.</li>
          <li>
            Donations show as pending until they are confirmed: automatically by Modem Pay, or by the organizer for
            money sent straight to their own number, once it has arrived in their wallet.
          </li>
          <li>Anyone with an account can report a fund, and we can hide funds and suspend accounts.</li>
        </ul>
        <p>
          Want to know more? Read <a href="#/how-it-works">how it works</a>, the <a href="#/faq">FAQ</a>, or{' '}
          <a href="#/contact">get in touch</a>.
        </p>
      </section>
    </InfoPage>
  );
}
