/**
 * Site-wide settings: navigation, fund categories, contact details and
 * payment-provider links. Change things here rather than in the pages.
 */

export const SITE_NAME = 'Crowdfund';

/**
 * Contact details shown on the Contact page and in the footer.
 * PLACEHOLDERS: replace with your real details before going live.
 * Leave a value empty ('') to hide that line.
 */
export const CONTACT = {
  email: 'support@example.com',
  phone: '+220 871 234 567',
  whatsapp: '+220 871 234 567',
  hours: 'Monday to Friday, 9:00 to 17:00',
  location: 'Serrekunda, The Gambia',
};

/** Main navigation (Log in / My account is added separately). */
export const NAV_LINKS = [
  { href: '#/', label: 'Home', match: (p) => p === '/' },
  { href: '#/browse', label: 'Browse funds', match: (p) => p === '/browse' || p === '/help' || p.startsWith('/fund/') },
  { href: '#/how-it-works', label: 'How it works', match: (p) => p === '/how-it-works' },
  { href: '#/about', label: 'About', match: (p) => p === '/about' },
  { href: '#/contact', label: 'Contact', match: (p) => p === '/contact' },
];

export const FOOTER_GROUPS = [
  {
    title: 'Explore',
    links: [
      { href: '#/', label: 'Home' },
      { href: '#/browse', label: 'Browse funds' },
      { href: '#/start', label: 'Start a fund' },
      { href: '#/how-it-works', label: 'How it works' },
    ],
  },
  {
    title: 'Help',
    links: [
      { href: '#/about', label: 'About' },
      { href: '#/contact', label: 'Contact' },
      { href: '#/faq', label: 'FAQ' },
    ],
  },
  {
    title: 'Legal',
    links: [
      { href: '#/terms', label: 'Terms of use' },
      { href: '#/privacy', label: 'Privacy policy' },
    ],
  },
];

/** Official sites of the mobile-money services (checked 29 Nov 2026). */
export const PAYMENT_LINKS = [
  { key: 'wave', label: 'Wave', href: 'https://www.wave.com/en/' },
  { key: 'afrimoney', label: 'AfriMoney', href: 'https://www.africell.com/market/the-gambia/' },
  { key: 'qmoney', label: 'QMoney', href: 'https://www.qmoney.gm/' },
];

/** Fund categories. Keep in sync with Campaign::CATEGORIES in crowdfund-api/app/Models/Campaign.php. */
export const CATEGORIES = [
  { key: 'medical', label: 'Medical' },
  { key: 'education', label: 'Education' },
  { key: 'emergency', label: 'Emergency' },
  { key: 'community', label: 'Community' },
  { key: 'farming', label: 'Farming' },
  { key: 'funeral', label: 'Funeral & memorial' },
  { key: 'business', label: 'Small business' },
  { key: 'other', label: 'Other' },
];

export const categoryLabel = (key) => CATEGORIES.find((c) => c.key === key)?.label ?? 'Other';
