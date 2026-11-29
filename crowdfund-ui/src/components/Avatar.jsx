import { initials } from '../lib';

const COLORS = ['#02a95c', '#ef8a3c', '#4f7be8', '#d4558a', '#2a9d9d', '#c79a1e'];

function colorFor(name) {
  let h = 0;
  for (const ch of name || '') h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return COLORS[h % COLORS.length];
}

export default function Avatar({ name, size = 44, anonymous = false }) {
  return (
    <span
      className={`avatar ${anonymous ? 'avatar-anon' : ''}`}
      style={{ '--size': `${size}px`, '--avatar': anonymous ? undefined : colorFor(name) }}
      aria-hidden="true"
    >
      {anonymous ? '♥' : initials(name)}
    </span>
  );
}
