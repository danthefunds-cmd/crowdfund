import { methodLogo } from '../lib';
import Icon from './Icon';
import MethodBadge from './MethodBadge';

/** Logo + name, used inside the clickable payment cards. */
export function MethodCardContent({ method, selected = false }) {
  const logo = methodLogo(method.key);
  return (
    <>
      {selected && (
        <span className="method-card-check" aria-hidden="true">
          <Icon name="check" size={14} strokeWidth={3} />
        </span>
      )}
      <span className="method-card-logo">
        {logo ? <img src={logo.src} alt="" /> : <MethodBadge method={method.key} size="lg" />}
      </span>
      <span className="method-card-name">{method.label}</span>
    </>
  );
}

/** Clickable card (a button) — used on the fund page to start donating with a method. */
export default function MethodCard({ method, onClick }) {
  return (
    <button type="button" className="method-card" onClick={onClick} aria-label={`Donate with ${method.label}`}>
      <MethodCardContent method={method} />
    </button>
  );
}
