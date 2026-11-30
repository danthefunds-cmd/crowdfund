import waveLogo from './assets/payments/wave.webp';
import afrimoneyLogo from './assets/payments/afrimoney.webp';
import qmoneyLogo from './assets/payments/qmoney.webp';
/** Format an amount in Gambian Dalasi, e.g. 1450 -> "D1,450", 12.5 -> "D12.50". */
export function formatMoney(value) {
  const n = Number(value) || 0;
  const whole = Number.isInteger(n);
  return (
    'D' +
    n.toLocaleString('en-GB', {
      minimumFractionDigits: whole ? 0 : 2,
      maximumFractionDigits: 2,
    })
  );
}

export function formatDate(iso) {
  return new Date(iso).toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** Date only, e.g. "2 Oct 2026". */
export function formatDay(iso) {
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });

/** "3 hours ago", "yesterday", ... */
export function timeAgo(iso) {
  const seconds = (new Date(iso).getTime() - Date.now()) / 1000;
  const units = [
    ['year', 31536000],
    ['month', 2592000],
    ['week', 604800],
    ['day', 86400],
    ['hour', 3600],
    ['minute', 60],
  ];
  for (const [unit, size] of units) {
    if (Math.abs(seconds) >= size) return rtf.format(Math.round(seconds / size), unit);
  }
  return 'just now';
}

export function initials(name) {
  const parts = (name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '♥';
  return ((parts[0][0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
}

export const percentRaised = (fund) =>
  fund.goal_amount > 0 ? Math.min(100, (fund.raised_amount / fund.goal_amount) * 100) : 0;

/** Copy text; falls back to a hidden textarea where the Clipboard API is unavailable (plain http on a phone). */
export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  }
}

/**
 * Shrink a photo in the browser before upload (max 1600px wide, JPEG).
 * Keeps uploads small on mobile data and under the server's 2 MB limit.
 */
export async function shrinkImage(file, maxWidth = 1600) {
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const scale = Math.min(1, maxWidth / bitmap.width);
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close?.();
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85));
    return blob ? new File([blob], 'photo.jpg', { type: 'image/jpeg' }) : file;
  } catch {
    return file;
  }
}

/**
 * Logo per payment method (files in src/assets/payments).
 * `iconPosition` picks which part of the logo shows in small square icons
 * (QMoney's file is wide, so the icon uses its left-hand hand symbol).
 */
export const METHOD_LOGOS = {
  wave: { src: waveLogo, iconPosition: 'center' },
  afrimoney: { src: afrimoneyLogo, iconPosition: 'center' },
  qmoney: { src: qmoneyLogo, iconPosition: 'left center' },
};

export const methodLogo = (key) => METHOD_LOGOS[key] ?? null;

/** Fallback colour + initial for a method without a logo file. */
export const methodStyle = (key) => ({ color: '#6b7280', initial: (key?.[0] ?? '?').toUpperCase() });

export const fundUrl = (id) => `${window.location.origin}${window.location.pathname}#/fund/${id}`;

/*
 * Gambian mobile numbers: 9 digits since 4 September 2026, starting with
 * 87 (Africell), 83 (QCell) or 86 (Comium). Gamcel hasn't migrated yet, so
 * its 7-digit numbers starting with 9 are accepted too. +220 is optional.
 * Keep in sync with App\Support\GambianPhone in crowdfund-api.
 */
export const PHONE_OLD_NUMBER = 'Use the new 9-digit number, e.g. 87 XXX XXXX';
const PHONE_WRONG_PREFIX = 'Gambian mobile numbers start with 87 (Africell), 83 (QCell), 86 (Comium) or 9 (Gamcel).';
const PHONE_INVALID = 'Enter a Gambian mobile number, e.g. 87 XXX XXXX.';
const PREFIXES = { 87: 'africell', 83: 'qcell', 86: 'comium' };
const NETWORK_NAMES = { africell: 'Africell', qcell: 'QCell', comium: 'Comium', gamcel: 'Gamcel' };
const NETWORK_PREFIX = { africell: '87', qcell: '83', comium: '86', gamcel: '9' };

/** e.g. "Use an Africell number starting with 87." */
function networkMessage(networks) {
  const parts = networks.map((n) => `${NETWORK_NAMES[n]} number starting with ${NETWORK_PREFIX[n]}`);
  const article = /^[AEIOU]/i.test(NETWORK_NAMES[networks[0]] ?? '') ? 'an' : 'a';
  return `Use ${article} ${parts.join(' or ')}.`;
}

/** Placeholder for a phone field, matching the networks it accepts. */
export const phonePlaceholder = (networks) => (networks?.length === 1 && networks[0] === 'qcell' ? 'e.g. 831 234 567' : 'e.g. 871 234 567');

/**
 * Check a typed number, optionally limited to some networks (e.g. ['africell']).
 * Returns { number: '+220 871 234 567', error: null, network: 'africell' } when
 * valid, { number: null, error: '…' } when not, and all null when empty.
 */
export function gambianMobile(input, networks = null) {
  const fail = (error) => ({ number: null, error, network: null });
  const compact = String(input ?? '').trim().replace(/[\s\-.()]/g, '');
  if (compact === '') return { number: null, error: null, network: null };
  const m = compact.match(/^(?:\+220|00220)?(\d+)$/);
  if (!m) return fail(PHONE_INVALID);
  let d = m[1];
  if ((d.length === 10 || d.length === 12) && d.startsWith('220')) d = d.slice(3);

  let network;
  let number;
  if (d.length === 9) {
    network = PREFIXES[d.slice(0, 2)];
    if (!network) return fail(PHONE_WRONG_PREFIX);
    number = `+220 ${d.slice(0, 3)} ${d.slice(3, 6)} ${d.slice(6)}`;
  } else if (d.length === 7) {
    if (!d.startsWith('9')) return fail(PHONE_OLD_NUMBER);
    network = 'gamcel';
    number = `+220 ${d.slice(0, 3)} ${d.slice(3)}`;
  } else {
    return fail(PHONE_INVALID);
  }

  if (networks && !networks.includes(network)) return fail(networkMessage(networks));
  return { number, error: null, network };
}

/** True when every [value, networks] pair is empty or valid (use before submitting). */
export const phonesValid = (...fields) => fields.every(([value, networks = null]) => !gambianMobile(value, networks).error);
