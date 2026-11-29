import Icon from '../components/Icon';
import InfoPage from '../components/InfoPage';
import { CONTACT } from '../site';

const waLink = (number) => `https://wa.me/${number.replace(/\D/g, '')}`;

export default function Contact() {
  const rows = [
    CONTACT.email && { icon: 'mail', label: 'Email', value: CONTACT.email, href: `mailto:${CONTACT.email}` },
    CONTACT.phone && { icon: 'phone', label: 'Phone', value: CONTACT.phone, href: `tel:${CONTACT.phone.replace(/\s/g, '')}` },
    CONTACT.whatsapp && { icon: 'chat', label: 'WhatsApp', value: CONTACT.whatsapp, href: waLink(CONTACT.whatsapp), external: true },
    CONTACT.hours && { icon: 'clock', label: 'Hours', value: CONTACT.hours },
    CONTACT.location && { icon: 'pin', label: 'Based in', value: CONTACT.location },
  ].filter(Boolean);

  return (
    <InfoPage title="Contact us" intro="Questions, problems or ideas? We're happy to help.">
      <div className="contact-grid">
        <ul className="card contact-list">
          {rows.map((r) => (
            <li key={r.label}>
              <span className="contact-icon" aria-hidden="true">
                <Icon name={r.icon} size={20} />
              </span>
              <span>
                <span className="contact-label">{r.label}</span>
                {r.href ? (
                  <a href={r.href} {...(r.external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
                    {r.value}
                  </a>
                ) : (
                  <span>{r.value}</span>
                )}
              </span>
            </li>
          ))}
        </ul>

        <div className="stack">
          <div className="card">
            <h2 className="card-title">A question about a donation?</h2>
            <p>
              Tell us the fund's name, the amount and the transaction ID from your confirmation message, and we'll look
              into it.
            </p>
          </div>
          <div className="card">
            <h2 className="card-title">Worried about a fund?</h2>
            <p>
              Use the <strong>Report this fund</strong> button at the bottom of the fund's page. Our team reviews every
              report.
            </p>
          </div>
          <p className="muted">
            Many questions are already answered in the <a href="#/faq">FAQ</a>.
          </p>
        </div>
      </div>
    </InfoPage>
  );
}
