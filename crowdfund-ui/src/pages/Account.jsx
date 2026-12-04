import { useEffect, useState } from 'react';
import { getAccount, savePaymentNumbers, saveProfile } from '../api';
import { endSession, updateSessionUser, useSession } from '../auth';
import Avatar from '../components/Avatar';
import MethodBadge from '../components/MethodBadge';
import PhoneField from '../components/PhoneField';
import { phonesValid } from '../lib';

function ProfileForm({ token, user, onSaved }) {
  const [name, setName] = useState(user.name);
  const [phone, setPhone] = useState(user.phone ?? '');
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [showErrors, setShowErrors] = useState(false);

  async function submit(e) {
    e.preventDefault();
    if (!phonesValid([phone])) {
      setShowErrors(true);
      return;
    }
    setSaving(true);
    setError('');
    setSaved(false);
    try {
      const res = await saveProfile(token, { name, phone });
      setPhone(res.user.phone ?? '');
      onSaved(res);
      setSaved(true);
    } catch (err) {
      if (err.status === 401) endSession();
      else setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="card stack" onSubmit={submit}>
      <h2 className="account-section-title">My details</h2>
      <label className="field">
        Name
        <input value={name} onChange={(e) => { setName(e.target.value); setSaved(false); }} required maxLength={255} autoComplete="name" />
      </label>
      <PhoneField
        label="Phone number"
        optional
        value={phone}
        onChange={(v) => { setPhone(v); setSaved(false); }}
        showError={showErrors}
        warning={user.phone_needs_update ? `Please update this number. ${user.phone_issue ?? ''}` : ''}
      />
      {error && <p className="alert alert-error" role="alert">{error}</p>}
      {saved && <p className="alert alert-success" role="status">Your details have been saved.</p>}
      <button type="submit" className="btn btn-primary" disabled={saving}>
        {saving ? 'Saving…' : 'Save details'}
      </button>
    </form>
  );
}

export default function Account() {
  const session = useSession();
  const [account, setAccount] = useState(null);
  const [numbers, setNumbers] = useState({});
  const [loadError, setLoadError] = useState('');
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [showErrors, setShowErrors] = useState(false);

  const token = session?.token;

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    getAccount(token)
      .then((res) => {
        if (cancelled) return;
        setAccount(res);
        setNumbers(Object.fromEntries(res.payment_numbers.map((p) => [p.method, p.number ?? ''])));
      })
      .catch((err) => {
        if (cancelled) return;
        if (err.status === 401) endSession();
        else setLoadError(err.message);
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  if (!session) {
    return (
      <div className="section container narrow">
        <div className="card stack center">
          <h1 className="page-title">My account</h1>
          <p className="muted">Log in to see your account and save your payout numbers.</p>
          <a href={`#/login?next=${encodeURIComponent('/account')}`} className="btn btn-primary btn-block">
            Log in or create an account
          </a>
        </div>
      </div>
    );
  }

  async function submit(e) {
    e.preventDefault();
    if (!phonesValid(...account.payment_numbers.map((p) => [numbers[p.method], p.networks]))) {
      setShowErrors(true);
      return;
    }
    setSaving(true);
    setError('');
    setSaved(false);
    try {
      const res = await savePaymentNumbers(token, numbers);
      setAccount(res);
      // Show the numbers the way the server stored them (e.g. "+220 871 234 567").
      setNumbers(Object.fromEntries(res.payment_numbers.map((p) => [p.method, p.number ?? ''])));
      setSaved(true);
    } catch (err) {
      if (err.status === 401) endSession();
      else setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="section container account-page">
      <header className="page-head">
        <h1>My account</h1>
      </header>

      {loadError && <p className="alert alert-error" role="alert">{loadError}</p>}

      <section className="card account-profile">
        <Avatar name={session.user.name} size={56} />
        <div className="grow">
          <p className="account-name">{session.user.name}</p>
          <p className="muted small">{session.user.email}</p>
        </div>
        <button type="button" className="btn btn-ghost btn-small" onClick={endSession}>
          Log out
        </button>
      </section>

      <a href="#/my-funds" className="card account-shortcut">
        <span>
          <strong>My funds</strong>
          <span className="muted small">Your funds, and donations waiting for you to confirm.</span>
        </span>
        <span aria-hidden="true">→</span>
      </a>

      <a href="#/my-donations" className="card account-shortcut">
        <span>
          <strong>My donations</strong>
          <span className="muted small">Every gift you made while logged in, and whether it is confirmed.</span>
        </span>
        <span aria-hidden="true">→</span>
      </a>

      {account && (
        <ProfileForm
          token={token}
          user={account.user}
          onSaved={(res) => {
            setAccount(res);
            updateSessionUser(res.user);
          }}
        />
      )}

      <form className="card stack" onSubmit={submit}>
        <div>
          <h2 className="account-section-title">My payout numbers</h2>
          <p className="muted small">
            The money given to your funds is paid out to these numbers. Donors who choose Other ways to pay can
            also send money straight to them, so they are shown, with your name, under that link on your fund pages. Use your 9-digit number starting with 87, 83 or 86 (or a 7-digit Gamcel number
            starting with 9), with or without +220. AfriMoney needs an Africell number (87) and QMoney a QCell number
            (83). Leave a box empty if you don't use that service. You need at least one payout number to start a fund.
          </p>
        </div>

        {!account && !loadError ? (
          <p className="muted">Loading…</p>
        ) : (
          account?.payment_numbers.map((p) => (
            <PhoneField
              key={p.method}
              label={
                <>
                  <MethodBadge method={p.method} />
                  {p.label} number
                </>
              }
              value={numbers[p.method] ?? ''}
              onChange={(v) => {
                setNumbers((n) => ({ ...n, [p.method]: v }));
                setSaved(false);
              }}
              showError={showErrors}
              networks={p.networks}
              warning={p.needs_update ? `Donors can't use this number. ${p.issue ?? ''}` : ''}
            />
          ))
        )}

        {error && <p className="alert alert-error" role="alert">{error}</p>}
        {saved && (
          <p className="alert alert-success" role="status">
            Your payout numbers have been saved.
          </p>
        )}

        <button type="submit" className="btn btn-primary btn-lg" disabled={saving || !account}>
          {saving ? 'Saving…' : 'Save numbers'}
        </button>
      </form>
    </div>
  );
}
