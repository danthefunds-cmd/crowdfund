import { methodLogo, methodStyle } from '../lib';

/** Small square payment-method icon (logo, or a coloured initial if there is no logo file). */
export default function MethodBadge({ method, size = 'md' }) {
  const logo = methodLogo(method);

  if (logo) {
    return (
      <span className={`method-badge method-badge-${size} method-badge-logo`} aria-hidden="true">
        <img src={logo.src} alt="" style={{ objectPosition: logo.iconPosition }} />
      </span>
    );
  }

  const { color, initial } = methodStyle(method);
  return (
    <span className={`method-badge method-badge-${size}`} style={{ '--method': color }} aria-hidden="true">
      {initial}
    </span>
  );
}
