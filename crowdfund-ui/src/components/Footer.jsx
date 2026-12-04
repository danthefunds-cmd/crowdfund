import { endSession } from '../auth';
import { CONTACT, FOOTER_GROUPS, PAYMENT_LINKS, SITE_NAME } from '../site';
import Icon from './Icon';
import MethodBadge from './MethodBadge';

const YEAR = new Date().getFullYear();

export default function Footer({ session }) {
  return (
    <footer className="footer">
      <div className="container">
        <div className="footer-grid">
          <div className="footer-about">
            <a href="#/" className="brand footer-brand-link">
              <span className="brand-mark" aria-hidden="true">
                <Icon name="heart" size={16} strokeWidth={2.2} />
              </span>
              <span>{SITE_NAME}</span>
            </a>
            <p>Raise money for the things that matter, with help from friends, family and neighbours across The Gambia.</p>
            {CONTACT.email && (
              <p>
                <a href={`mailto:${CONTACT.email}`}>{CONTACT.email}</a>
              </p>
            )}
          </div>

          {FOOTER_GROUPS.map((g) => (
            <nav key={g.title} className="footer-col" aria-label={g.title}>
              <h2 className="footer-title">{g.title}</h2>
              <ul>
                {g.links.map((l) => (
                  <li key={l.href}>
                    <a href={l.href}>{l.label}</a>
                  </li>
                ))}
              </ul>
            </nav>
          ))}

          {/* Links to the services' own websites, not payment choices: donors pay with one button (Modem Pay). */}
          <nav className="footer-col" aria-label="Mobile-money services">
            <h2 className="footer-title">Mobile-money services</h2>
            <ul>
              {PAYMENT_LINKS.map((p) => (
                <li key={p.key}>
                  <a href={p.href} target="_blank" rel="noopener noreferrer" className="footer-pay-link">
                    <MethodBadge method={p.key} size="sm" />
                    {p.label}
                    <Icon name="external" size={13} className="footer-ext" />
                    <span className="sr-only">(opens in a new tab)</span>
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        </div>

        <div className="footer-bottom">
          <p>
            © {YEAR} {SITE_NAME}. Donations go straight to each fund's organizer.
          </p>
          <nav className="footer-account" aria-label="Account">
            {session ? (
              <>
                <a href="#/my-funds">My funds</a>
                <a href="#/my-donations">My donations</a>
                <a href="#/account">My account</a>
                <button type="button" className="footer-link-btn" onClick={endSession}>
                  Log out
                </button>
              </>
            ) : (
              <a href="#/login">Log in</a>
            )}
            <a href="#/admin">Admin</a>
          </nav>
        </div>
      </div>
    </footer>
  );
}
