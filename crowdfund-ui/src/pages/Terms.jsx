import InfoPage from '../components/InfoPage';

export default function Terms() {
  return (
    <InfoPage
      title="Terms of use"
      intro="The rules for using Crowdfund. Please read them before you start a fund or give."
      updated="29 November 2026"
    >
      <div className="prose">
        <h2>1. About these terms</h2>
        <p>
          By using Crowdfund you agree to these terms. If you don't agree, please don't use the site. We may update
          these terms; the date at the top shows when they last changed.
        </p>

        <h2>2. What Crowdfund does</h2>
        <p>
          Crowdfund lets people publish fundraising pages and lets supporters give to them with mobile money (Wave,
          AfriMoney and QMoney). Supporters pay with mobile money through Modem Pay, or, as a backup, send money directly
          to the organizer's own number. Payment through Modem Pay is currently in test mode: no real money is taken,
          and payouts to organizers are only simulated. Crowdfund does not receive or hold money sent directly to an
          organizer, and is not a bank.
        </p>

        <h2>3. Your account</h2>
        <ul>
          <li>Give your real name and keep your details up to date.</li>
          <li>Keep your password private. You are responsible for what happens in your account.</li>
          <li>One person, one account. Don't create accounts for other people without their permission.</li>
        </ul>

        <h2>4. Starting a fund</h2>
        <ul>
          <li>Everything in your fund (story, goal, photo and organizer name) must be true and not misleading.</li>
          <li>Use the money for the purpose you described.</li>
          <li>Only add payout numbers that are yours. Your number and name are shown to donors who choose to send money to you directly.</li>
          <li>Only use photos you have the right to use.</li>
          <li>We check every new fund and may decline, hide or remove any fund at any time.</li>
        </ul>

        <h2>5. Giving</h2>
        <ul>
          <li>Give only what you can afford. Gifts are voluntary.</li>
          <li>
            Because you pay the organizer directly, Crowdfund can't refund or reverse a payment. If something goes
            wrong, contact the organizer and your mobile-money service.
          </li>
          <li>
            Enter the real transaction ID from your confirmation message. Each ID can be used once. The organizer (or our
            team) confirms a payment before it counts toward a fund's total, and may reject any they can't find.
          </li>
          <li>Tips are optional, are paid separately to Crowdfund, and are not part of your donation.</li>
        </ul>

        <h2>6. Not allowed</h2>
        <ul>
          <li>Fake, misleading or duplicate funds, or pretending to be someone else.</li>
          <li>Raising money for anything illegal, or for hate, violence or harassment.</li>
          <li>Entering transaction IDs for payments you didn't make.</li>
          <li>Trying to break, overload or misuse the site.</li>
        </ul>

        <h2>7. Reports, hiding and suspension</h2>
        <p>
          Anyone with an account can report a fund. We review reports and may hide funds, reject donations or suspend
          accounts that break these terms, with or without notice.
        </p>

        <h2>8. Our responsibility</h2>
        <p>
          We check funds and payments in good faith, but we can't guarantee that every fund is genuine or that money
          will be used as promised. Crowdfund is provided as it is. As far as the law allows, we are not responsible for
          losses caused by organizers, donors, mobile-money services or events outside our control.
        </p>

        <h2>9. Contact</h2>
        <p>
          Questions about these terms? <a href="#/contact">Contact us</a>. See also our{' '}
          <a href="#/privacy">privacy policy</a>.
        </p>
      </div>
    </InfoPage>
  );
}
