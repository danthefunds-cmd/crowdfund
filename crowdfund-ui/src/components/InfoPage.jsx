/** Simple text page layout: title, short intro, then the content. */
export default function InfoPage({ title, intro, updated, children, wide = false }) {
  return (
    <div className="section">
      <div className={`container info-page ${wide ? 'info-page-wide' : ''}`}>
        <header className="page-head">
          <h1>{title}</h1>
          {intro && <p>{intro}</p>}
          {updated && <p className="muted small">Last updated: {updated}</p>}
        </header>
        {children}
      </div>
    </div>
  );
}
