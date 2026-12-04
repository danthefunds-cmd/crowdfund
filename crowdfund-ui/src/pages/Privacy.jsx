import InfoPage from '../components/InfoPage';

export default function Privacy() {
  return (
    <InfoPage
      title="Privacy policy"
      intro="What information we collect, what is shown publicly, and how we use it."
      updated="29 November 2026"
    >
      <div className="prose">
        <h2>What we collect</h2>
        <ul>
          <li>
            <strong>Your account:</strong> name, email address, an optional phone number, and your password (stored
            only in scrambled, hashed form).
          </li>
          <li>
            <strong>Your payout numbers:</strong> the Wave, AfriMoney or QMoney numbers you save in My account.
          </li>
          <li>
            <strong>Funds:</strong> the title, category, story, goal, organizer name and photo you enter.
          </li>
          <li>
            <strong>Donations:</strong> the amount, payment method, transaction ID, the number it was sent to, your name
            if you give it, and your account if you were logged in. The same for tips.
          </li>
          <li>
            <strong>Reports:</strong> the reason and any note you add when you report a fund.
          </li>
          <li>
            <strong>Technical data:</strong> your IP address, used to stop abuse (for example, too many login attempts)
            and kept in server logs. Your browser stores your login so you stay signed in.
          </li>
        </ul>

        <h2>What is public</h2>
        <ul>
          <li>
            Each live fund's title, category, story, goal, photo, organizer name, amount raised and number of donations.
          </li>
          <li>
            <strong>The fund owner's name and payout numbers</strong>, under Other ways to pay, for donors who send money directly.
          </li>
          <li>Recent donations on a fund: the donor's name (or "Anonymous") and the amount.</li>
        </ul>
        <p>Your email address, password, phone number and reports are never shown publicly.</p>

        <h2>How we use it</h2>
        <ul>
          <li>To run your account and show your funds.</li>
          <li>To check funds before they go live and check donations before they count.</li>
          <li>To review reports and keep the site safe from fraud and abuse.</li>
          <li>To answer you when you contact us.</li>
        </ul>
        <p>We don't sell your information or use it for advertising.</p>

        <h2>Who we share it with</h2>
        <p>
          Our team sees what they need to review funds, donations and reports. We may share information if the law
          requires it, or to help investigate fraud. Payments happen in your mobile-money app, not on Crowdfund, so
          your mobile-money service handles those under its own privacy policy.
        </p>

        <h2>Your choices</h2>
        <ul>
          <li>Change your name, phone and payout numbers at any time in My account.</li>
          <li>Give anonymously by leaving the name box empty.</li>
          <li>
            To see the information we hold about you, or to close your account, <a href="#/contact">contact us</a>.
          </li>
        </ul>

        <h2>How long we keep it</h2>
        <p>
          We keep account, fund and donation records for as long as your account is open and as needed to resolve
          disputes, prevent fraud and meet legal duties.
        </p>

        <h2>Changes</h2>
        <p>
          We may update this policy; the date at the top shows when it last changed. Questions?{' '}
          <a href="#/contact">Contact us</a>. See also our <a href="#/terms">terms of use</a>.
        </p>
      </div>
    </InfoPage>
  );
}
