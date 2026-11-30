import { useState } from 'react';

// Warm palettes for the drawn placeholder: [sky, sun, far hill, near hill]
const PALETTES = [
  ['#fff1e6', '#ffb37a', '#f6c9a3', '#ef9f6b'],
  ['#e9f8f0', '#ffd166', '#a8e0c1', '#02a95c'],
  ['#eef4ff', '#ffcf70', '#bcd1ff', '#6f93e8'],
  ['#fff8de', '#ff9f5a', '#ffe08a', '#e8b33c'],
  ['#fdeef3', '#ffb86b', '#f6bfd2', '#e17aa0'],
  ['#eaf7f7', '#ffc56b', '#a9dede', '#3aa7a7'],
];

/**
 * Fund photo, or a friendly drawn placeholder when there is none (or it fails to load).
 * Cards use the small 600px version; `full` (the fund page) uses the 1200px one.
 */
export default function FundImage({ fund, className = '', eager = false, full = false }) {
  const [failed, setFailed] = useState(false);
  const src = full ? fund.image_url : (fund.card_image_url ?? fund.image_url);

  if (src && !failed) {
    return (
      <div className={`fund-image ${className}`}>
        <img
          src={src}
          alt=""
          loading={eager ? 'eager' : 'lazy'}
          decoding="async"
          onError={() => setFailed(true)}
        />
      </div>
    );
  }

  const [sky, sun, far, near] = PALETTES[(Number(fund.id) || 0) % PALETTES.length];

  return (
    <div className={`fund-image ${className}`}>
      <svg viewBox="0 0 400 250" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <rect width="400" height="250" fill={sky} />
        <circle cx="300" cy="78" r="38" fill={sun} opacity="0.9" />
        <path d="M0 175 Q90 120 190 160 T400 150 V250 H0Z" fill={far} />
        <path d="M0 205 Q120 165 250 200 T400 195 V250 H0Z" fill={near} opacity="0.9" />
        <path
          transform="translate(176 92) scale(2)"
          d="M12 20.5s-7.5-4.4-9.3-9.2C1.6 8 3.6 4.5 7.1 4.5c2 0 3.6 1.1 4.9 2.8 1.3-1.7 2.9-2.8 4.9-2.8 3.5 0 5.5 3.5 4.4 6.8-1.8 4.8-9.3 9.2-9.3 9.2z"
          fill="#fff"
          opacity="0.85"
        />
      </svg>
    </div>
  );
}
