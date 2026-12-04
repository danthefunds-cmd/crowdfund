import InfoPage from '../components/InfoPage';

const GROUPS = [
  {
    title: 'Giving',
    items: [
      {
        q: 'Do I need an account to give?',
        a: 'No. Anyone can give. You only need an account to start a fund or to report one.',
      },
      {
        q: 'Where does my money go?',
        a: "Tap Pay with mobile money and choose Wave, AfriMoney or QMoney on Modem Pay's secure page. The payment is recorded for the fund, and Crowdfund pays it out to the organizer's payout number. This is in test mode for now, so no real money is taken and payouts are only simulated. As a backup, Other ways to pay lets you send the money yourself straight to the organizer's own number.",
      },
      {
        q: 'Why do I need to enter a transaction ID?',
        a: 'Only when you send mobile money to the organizer yourself. Your mobile-money service sends you a confirmation message with a transaction ID, and the organizer uses it to find your payment in their wallet before it counts. When you pay online you enter nothing: Modem Pay tells us about the payment.',
      },
      {
        q: 'When will my donation show on the fund?',
        a: "An online payment counts as soon as Modem Pay confirms it, usually within a minute. Money sent straight to the organizer's own number stays pending until they see it in their wallet and confirm it. Either way it is then added to the fund's total. If you were logged in, you can follow it in My donations.",
      },
      {
        q: 'Can I give without showing my name?',
        a: 'Yes. Leave the name box empty and your gift will show as Anonymous.',
      },
      {
        q: 'Can I get my money back?',
        a: "Crowdfund can't reverse money you sent straight to the organizer's own number: contact the organizer first. Online payments are in test mode, so no real money is taken. If you think a fund is a scam, report it and contact your mobile-money service.",
      },
    ],
  },
  {
    title: 'Starting a fund',
    items: [
      {
        q: 'How do I start a fund?',
        a: 'Create a free account, add a payout number in My account, then press Start a fund. Choose a category, tell your story, set a goal and add a photo if you like.',
      },
      {
        q: 'Why do I need to add a payout number?',
        a: 'Your payout number (Wave, AfriMoney or QMoney) is where the money given to your fund is paid out to. Donors who choose Other ways to pay can also send money straight to it, so it is shown, with your name, under that link on your fund pages.',
      },
      {
        q: 'Why is my fund waiting for approval?',
        a: 'Our team checks every new fund before it goes on the site. You can follow its status in My funds.',
      },
      {
        q: 'Can I change my number later?',
        a: 'Yes, in My account. Donations made before the change still show the number they were sent to.',
      },
    ],
  },
  {
    title: 'Fees and safety',
    items: [
      {
        q: 'Does Crowdfund charge a fee?',
        a: "No. Starting a fund and giving are free, and we don't take a cut. Your mobile-money service may charge its usual transfer fee. Donors can add an optional tip to support Crowdfund.",
      },
      {
        q: 'How do I pay?',
        a: "With mobile money: tap Pay with mobile money and choose Wave, AfriMoney or QMoney on Modem Pay's page. If that doesn't work for you, Other ways to pay lets you send the money straight to the organizer's own number.",
      },
      {
        q: 'What if a fund looks fake?',
        a: 'Log in and press Report this fund at the bottom of its page. Our team reviews every report and can hide the fund and suspend the account.',
      },
    ],
  },
];

export default function Faq() {
  return (
    <InfoPage title="Frequently asked questions" intro="Quick answers about giving, starting a fund and staying safe.">
      {GROUPS.map((g) => (
        <section key={g.title} className="info-section">
          <h2>{g.title}</h2>
          <div className="faq-list">
            {g.items.map((item) => (
              <details key={item.q} className="faq-item">
                <summary>{item.q}</summary>
                <p>{item.a}</p>
              </details>
            ))}
          </div>
        </section>
      ))}
      <p className="muted">
        Still have a question? <a href="#/contact">Contact us</a>.
      </p>
    </InfoPage>
  );
}
