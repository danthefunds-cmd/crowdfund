import { useEffect, useMemo, useState } from 'react';
import { getCampaigns } from '../api';
import FundCard from '../components/FundCard';
import Icon from '../components/Icon';
import StartFundForm from '../components/StartFundForm';
import { CATEGORIES } from '../site';

const normalize = (s) =>
  (s ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');

/** Keep the filters in the address (#/browse?q=..&category=..) so a filtered list can be shared. */
function writeFilters(q, category) {
  const params = new URLSearchParams();
  if (q.trim()) params.set('q', q.trim());
  if (category) params.set('category', category);
  const qs = params.toString();
  // replaceState: no new history entry per keystroke, and no hashchange (which would scroll to the top).
  window.history.replaceState(null, '', `#/browse${qs ? `?${qs}` : ''}`);
}

export default function Browse({ query, startOpen = false }) {
  const [funds, setFunds] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [q, setQ] = useState(() => query?.get('q') ?? '');
  const [category, setCategory] = useState(() => {
    const c = query?.get('category') ?? '';
    return CATEGORIES.some((x) => x.key === c) ? c : '';
  });

  useEffect(() => {
    getCampaigns()
      .then(setFunds)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  function update(nextQ, nextCategory) {
    setQ(nextQ);
    setCategory(nextCategory);
    if (!startOpen) writeFilters(nextQ, nextCategory);
  }

  const counts = useMemo(() => {
    const c = {};
    funds.forEach((f) => {
      c[f.category] = (c[f.category] ?? 0) + 1;
    });
    return c;
  }, [funds]);

  const results = useMemo(() => {
    const words = normalize(q).split(/\s+/).filter(Boolean);
    return funds.filter((f) => {
      if (category && f.category !== category) return false;
      if (!words.length) return true;
      const text = normalize(`${f.title} ${f.organizer_name} ${f.description}`);
      return words.every((w) => text.includes(w));
    });
  }, [funds, q, category]);

  const filtered = q.trim() !== '' || category !== '';

  return (
    <div className="section">
      <div className="container">
        <header className="page-head">
          <h1>Browse funds</h1>
          <p>Every gift counts. Find a cause you care about and help it reach its goal.</p>
        </header>

        <StartFundForm
          startOpen={startOpen}
          onCreated={(fund) => {
            window.location.hash = `#/fund/${fund.id}`;
          }}
        />

        <div className="browse-filters" role="search">
          <label className="search-box">
            <Icon name="search" size={18} />
            <span className="sr-only">Search funds by name, organizer or story</span>
            <input
              type="search"
              value={q}
              onChange={(e) => update(e.target.value, category)}
              placeholder="Search funds"
              enterKeyHint="search"
              maxLength={100}
            />
            {q && (
              <button type="button" className="search-clear" onClick={() => update('', category)} aria-label="Clear search">
                <Icon name="close" size={16} />
              </button>
            )}
          </label>

          <div className="category-chips" role="group" aria-label="Category">
            <button
              type="button"
              className={`cat-chip ${category === '' ? 'selected' : ''}`}
              aria-pressed={category === ''}
              onClick={() => update(q, '')}
            >
              All
            </button>
            {CATEGORIES.map((c) => (
              <button
                key={c.key}
                type="button"
                className={`cat-chip ${category === c.key ? 'selected' : ''}`}
                aria-pressed={category === c.key}
                onClick={() => update(q, category === c.key ? '' : c.key)}
              >
                {c.label}
                {!loading && <span className="cat-count">{counts[c.key] ?? 0}</span>}
              </button>
            ))}
          </div>
        </div>

        <div className="section-head list-head">
          <h2 className="section-title">{filtered ? 'Results' : 'All funds'}</h2>
          {!loading && !error && (
            <span className="muted" role="status">
              {results.length} {results.length === 1 ? 'fund' : 'funds'}
            </span>
          )}
        </div>

        {error && <p className="alert alert-error" role="alert">Could not load funds. {error}</p>}

        {loading ? (
          <div className="fund-grid">
            {[1, 2, 3].map((i) => (
              <div key={i} className="fund-card skeleton" />
            ))}
          </div>
        ) : (
          !error &&
          (results.length === 0 ? (
            <div className="empty-state">
              {filtered ? (
                <>
                  <p>No funds match your search.</p>
                  <button type="button" className="btn btn-outline" onClick={() => update('', '')}>
                    Clear filters
                  </button>
                </>
              ) : (
                <p>No funds yet. Start the first one above.</p>
              )}
            </div>
          ) : (
            <div className="fund-grid">
              {results.map((f) => (
                <FundCard key={f.id} fund={f} />
              ))}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
