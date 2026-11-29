import { useState } from 'react';
import { reportFund } from '../api';
import { endSession, useSession } from '../auth';
import Sheet from './Sheet';

const REASONS = [
  { value: 'scam', label: 'Scam' },
  { value: 'fake_story', label: 'Fake story' },
  { value: 'inappropriate', label: 'Inappropriate' },
  { value: 'other', label: 'Other' },
];

export default function ReportSheet({ fund, onClose }) {
  const session = useSession();
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);

  const loginHref = `#/login?next=${encodeURIComponent(`/fund/${fund.id}`)}`;

  async function submit(e) {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      await reportFund(session.token, fund.id, { reason, note: note.trim() || null });
      setDone(true);
    } catch (err) {
      if (err.status === 401) {
        await endSession();
        setError('Your login has expired. Please log in again.');
      } else {
        setError(err.message);
      }
    } finally {
      setSaving(false);
    }
  }

  if (!session) {
    return (
      <Sheet title="Report this fund" onClose={onClose}>
        <div className="stack">
          <p className="muted">
            To keep reports genuine, you need to be logged in to report a fund. It only takes a minute.
          </p>
          <a href={loginHref} className="btn btn-primary btn-block btn-lg">
            Log in or create an account
          </a>
          <button type="button" className="btn btn-ghost btn-block" onClick={onClose}>
            Cancel
          </button>
        </div>
      </Sheet>
    );
  }

  if (done) {
    return (
      <Sheet title="Thank you" onClose={onClose}>
        <div className="done stack">
          <div className="done-icon" aria-hidden="true">✓</div>
          <p className="muted">
            Your report has been sent. Our team will look at <strong>{fund.title}</strong> and take action if
            needed.
          </p>
          <button type="button" className="btn btn-primary btn-block" onClick={onClose}>
            Close
          </button>
        </div>
      </Sheet>
    );
  }

  return (
    <Sheet title="Report this fund" onClose={onClose}>
      <form className="stack" onSubmit={submit}>
        <p className="muted small">
          Tell us what's wrong with <strong>{fund.title}</strong>. Reports are private and only seen by our team.
        </p>
        <label className="field">
          Reason
          <select value={reason} onChange={(e) => setReason(e.target.value)} required>
            <option value="" disabled>
              Choose a reason…
            </option>
            {REASONS.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>
            Note <span className="optional">{reason === 'other' ? '(required)' : '(optional)'}</span>
          </span>
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={4}
            maxLength={1000}
            required={reason === 'other'}
            placeholder="Anything that helps us check this fund"
          />
        </label>
        {error && <p className="alert alert-error" role="alert">{error}</p>}
        <button type="submit" className="btn btn-danger btn-block btn-lg" disabled={saving}>
          {saving ? 'Sending…' : 'Send report'}
        </button>
        <p className="muted small center">
          Reporting as {session.user.name}.{' '}
          <button type="button" className="link-btn" onClick={endSession}>
            Not you? Log out
          </button>
        </p>
      </form>
    </Sheet>
  );
}
