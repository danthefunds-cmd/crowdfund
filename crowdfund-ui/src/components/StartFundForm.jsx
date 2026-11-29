import { useEffect, useRef, useState } from 'react';
import { createCampaign, getAccount } from '../api';
import { endSession, useSession } from '../auth';
import { shrinkImage } from '../lib';
import { CATEGORIES } from '../site';
import Icon from './Icon';

const ACCEPT = 'image/jpeg,image/png,image/webp';
const EMPTY = { title: '', category: '', organizer_name: '', goal_amount: '', description: '' };

export default function StartFundForm({ startOpen = false, onCreated }) {
  const session = useSession();
  const [open, setOpen] = useState(startOpen);
  const [form, setForm] = useState(EMPTY);
  const [photo, setPhoto] = useState(null);
  const [preview, setPreview] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  // Donors pay the owner's own number, so a fund needs one: null = still checking.
  const [hasNumber, setHasNumber] = useState(null);
  const fileRef = useRef(null);
  const cardRef = useRef(null);

  useEffect(() => setOpen(startOpen), [startOpen]);

  useEffect(() => {
    if (open && session) setForm((f) => (f.organizer_name ? f : { ...f, organizer_name: session.user.name }));
  }, [open, session]);

  const token = session?.token;
  useEffect(() => {
    if (!open || !token) return;
    let cancelled = false;
    getAccount(token)
      .then((res) => !cancelled && setHasNumber(res.payment_numbers.some((p) => p.number && !p.needs_update)))
      .catch(() => !cancelled && setHasNumber(true)); // can't tell: let the server decide on submit
    return () => {
      cancelled = true;
    };
  }, [open, token]);

  useEffect(() => {
    if (startOpen) cardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [startOpen]);

  // Free the preview URL when it changes / on unmount.
  useEffect(() => () => preview && URL.revokeObjectURL(preview), [preview]);

  const update = (field) => (e) => setForm({ ...form, [field]: e.target.value });

  function choosePhoto(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!ACCEPT.split(',').includes(file.type)) {
      setError('Please choose a JPG, PNG or WebP photo.');
      return;
    }
    setError('');
    setPhoto(file);
    setPreview(URL.createObjectURL(file));
  }

  function removePhoto() {
    setPhoto(null);
    setPreview('');
  }

  async function submit(e) {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const data = new FormData();
      Object.entries(form).forEach(([k, v]) => data.append(k, v.trim ? v.trim() : v));
      if (photo) data.append('image', await shrinkImage(photo));
      const fund = await createCampaign(data, session.token);
      setForm(EMPTY);
      removePhoto();
      onCreated(fund);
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

  if (!open) {
    return (
      <section className="start-card start-card-closed" ref={cardRef}>
        <div className="start-icon" aria-hidden="true">
          <Icon name="heart" size={26} />
        </div>
        <div className="grow">
          <h2>Need help with something?</h2>
          <p className="muted">Start a fund in a few minutes and share it with the people who care.</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setOpen(true)}>
          Start a fund
        </button>
      </section>
    );
  }

  if (!session) {
    return (
      <section className="start-card start-card-closed" ref={cardRef} id="start">
        <div className="start-icon" aria-hidden="true">
          <Icon name="heart" size={26} />
        </div>
        <div className="grow">
          <h2>Log in to start a fund</h2>
          <p className="muted">
            You need a free account to start a fund, so donors know who is behind it. New funds are checked by our
            team before they go live.
          </p>
        </div>
        <a href={`#/login?next=${encodeURIComponent('/start')}`} className="btn btn-primary">
          Log in or sign up
        </a>
      </section>
    );
  }

  if (hasNumber === false) {
    return (
      <section className="start-card start-card-closed" ref={cardRef} id="start">
        <div className="start-icon" aria-hidden="true">
          <Icon name="heart" size={26} />
        </div>
        <div className="grow">
          <h2>First, add your mobile-money number</h2>
          <p className="muted">
            Donors send money straight to your own Wave, AfriMoney or QMoney number. Add at least one 9-digit number
            (starting with 87, 83 or 86) in My account, then come back to start your fund.
          </p>
        </div>
        <a href="#/account" className="btn btn-primary">
          Add my number
        </a>
      </section>
    );
  }

  return (
    <section className="start-card" ref={cardRef} id="start">
      <div className="start-card-head">
        <h2>Start a fund</h2>
        <button type="button" className="icon-btn" onClick={() => setOpen(false)} aria-label="Close form">
          <Icon name="close" size={18} />
        </button>
      </div>

      <form className="start-form" onSubmit={submit}>
        <div className="start-photo">
          {preview ? (
            <div className="photo-preview">
              <img src={preview} alt="Selected fund photo" />
              <div className="photo-actions">
                <button type="button" className="btn btn-small btn-white" onClick={() => fileRef.current.click()}>
                  Change
                </button>
                <button type="button" className="btn btn-small btn-white" onClick={removePhoto}>
                  Remove
                </button>
              </div>
            </div>
          ) : (
            <button type="button" className="photo-drop" onClick={() => fileRef.current.click()}>
              <Icon name="camera" size={30} />
              <strong>Add a photo</strong>
              <span>A clear photo helps people connect with your story.</span>
            </button>
          )}
          <input ref={fileRef} type="file" accept={ACCEPT} onChange={choosePhoto} hidden />
        </div>

        <div className="start-fields">
          <label className="field">
            Fund title
            <input
              value={form.title}
              onChange={update('title')}
              required
              maxLength={255}
              placeholder="e.g. Help Awa finish nursing school"
            />
          </label>
          <label className="field">
            Category
            <select value={form.category} onChange={update('category')} required>
              <option value="" disabled>
                Choose a category
              </option>
              {CATEGORIES.map((c) => (
                <option key={c.key} value={c.key}>
                  {c.label}
                </option>
              ))}
            </select>
          </label>
          <div className="field-row">
            <label className="field">
              Your name
              <input
                value={form.organizer_name}
                onChange={update('organizer_name')}
                required
                maxLength={255}
                autoComplete="name"
                placeholder="Organizer name"
              />
            </label>
            <label className="field">
              Goal
              <div className="money-input">
                <span aria-hidden="true">D</span>
                <input
                  type="number"
                  inputMode="decimal"
                  min="1"
                  step="0.01"
                  value={form.goal_amount}
                  onChange={update('goal_amount')}
                  required
                  placeholder="50,000"
                />
              </div>
            </label>
          </div>
          <label className="field">
            Your story
            <textarea
              value={form.description}
              onChange={update('description')}
              required
              rows={5}
              maxLength={5000}
              placeholder="Who is this for, what happened, and how will the money help?"
            />
          </label>

          {error && <p className="alert alert-error" role="alert">{error}</p>}

          <button type="submit" className="btn btn-primary btn-lg" disabled={saving || hasNumber === null}>
            {saving ? 'Creating your fund…' : 'Create fund'}
          </button>
          <p className="muted small">Our team checks every new fund before it appears on the site.</p>
        </div>
      </form>
    </section>
  );
}
