import { useState } from 'react';
import { login, register } from '../api';
import { startSession, useSession } from '../auth';
import PhoneField from '../components/PhoneField';
import { phonesValid } from '../lib';

/** Only allow redirects back into this site (e.g. "/fund/3"). */
const safeNext = (next) => (next && /^\/[\w/-]*$/.test(next) ? next : '/');

export default function Login({ next }) {
  const session = useSession();
  const [mode, setMode] = useState('login'); // login | register
  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '', password_confirmation: '' });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const target = safeNext(next);

  const update = (field) => (e) => setForm({ ...form, [field]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    if (mode === 'register' && !phonesValid([form.phone])) {
      setShowErrors(true);
      return;
    }
    setSaving(true);
    setError('');
    try {
      const result =
        mode === 'login'
          ? await login(form.email, form.password)
          : await register(form);
      startSession(result);
      window.location.hash = `#${target}`;
    } catch (err) {
      setError(err.status === 429 ? 'Too many attempts. Please wait a minute and try again.' : err.message);
      setSaving(false);
    }
  }

  if (session) {
    return (
      <div className="section container narrow">
        <div className="card stack center">
          <h1 className="page-title">You're logged in</h1>
          <p className="muted">Signed in as {session.user.name}.</p>
          <a href={`#${target}`} className="btn btn-primary btn-block">
            Continue
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="section container narrow">
      <form className="card stack" onSubmit={submit}>
        <div className="tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'login'}
            className={`tab ${mode === 'login' ? 'active' : ''}`}
            onClick={() => setMode('login')}
          >
            Log in
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'register'}
            className={`tab ${mode === 'register' ? 'active' : ''}`}
            onClick={() => setMode('register')}
          >
            Create account
          </button>
        </div>

        <h1 className="page-title">{mode === 'login' ? 'Welcome back' : 'Create your account'}</h1>
        {target.startsWith('/fund/') && <p className="muted small">You need an account to report a fund.</p>}
        {target === '/start' && <p className="muted small">You need an account to start a fund.</p>}

        {mode === 'register' && (
          <label className="field">
            Your name
            <input value={form.name} onChange={update('name')} required maxLength={255} autoComplete="name" />
          </label>
        )}
        <label className="field">
          Email
          <input type="email" value={form.email} onChange={update('email')} required autoComplete="email" />
        </label>
        {mode === 'register' && (
          <PhoneField
            label="Phone number"
            optional
            value={form.phone}
            onChange={(phone) => setForm((f) => ({ ...f, phone }))}
            showError={showErrors}
          />
        )}
        <label className="field">
          Password
          <input
            type="password"
            value={form.password}
            onChange={update('password')}
            required
            minLength={mode === 'register' ? 8 : undefined}
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
          />
        </label>
        {mode === 'register' && (
          <label className="field">
            Confirm password
            <input
              type="password"
              value={form.password_confirmation}
              onChange={update('password_confirmation')}
              required
              minLength={8}
              autoComplete="new-password"
            />
          </label>
        )}

        {error && <p className="alert alert-error" role="alert">{error}</p>}

        <button type="submit" className="btn btn-primary btn-block btn-lg" disabled={saving}>
          {saving ? 'Please wait…' : mode === 'login' ? 'Log in' : 'Create account'}
        </button>
      </form>
    </div>
  );
}
