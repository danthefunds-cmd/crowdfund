import { useEffect, useId, useRef, useState } from 'react';
import { NAV_LINKS, SITE_NAME } from '../site';
import Avatar from './Avatar';
import Icon from './Icon';

/**
 * Top navigation. Wide screens show every link in one row; narrower
 * screens show a menu button that opens the links as a drop-down panel.
 */
export default function Navbar({ path, session }) {
  const [open, setOpen] = useState(false);
  const [openedAt, setOpenedAt] = useState(path);
  const menuId = useId();
  const buttonRef = useRef(null);

  // Close the menu whenever the page changes.
  if (open && openedAt !== path) setOpen(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  function toggle() {
    setOpenedAt(path);
    setOpen(!open);
  }

  const loginHref = `#/login?next=${encodeURIComponent(path === '/login' ? '/' : path)}`;

  return (
    <header className="topbar">
      <div className="container topbar-inner">
        <a href="#/" className="brand" aria-label={`${SITE_NAME} home`}>
          <span className="brand-mark" aria-hidden="true">
            <Icon name="heart" size={18} strokeWidth={2.2} />
          </span>
          <span className="brand-name">{SITE_NAME}</span>
        </a>

        <nav className={`mainnav ${open ? 'is-open' : ''}`} id={menuId} aria-label="Main">
          <ul className="mainnav-links">
            {NAV_LINKS.map((l) => {
              const active = l.match(path);
              return (
                <li key={l.href}>
                  <a href={l.href} className={active ? 'active' : ''} aria-current={active ? 'page' : undefined}>
                    {l.label}
                  </a>
                </li>
              );
            })}
          </ul>
          <div className="mainnav-actions">
            {session ? (
              <a href="#/account" className="account-link" aria-current={path === '/account' ? 'page' : undefined}>
                <Avatar name={session.user.name} size={34} />
                <span className="account-link-label">My account</span>
              </a>
            ) : (
              <a href={loginHref} className={`login-link ${path === '/login' ? 'active' : ''}`}>
                Log in
              </a>
            )}
            <a href="#/start" className="btn btn-primary btn-small">
              Start a fund
            </a>
          </div>
        </nav>

        <button
          ref={buttonRef}
          type="button"
          className="menu-btn"
          aria-expanded={open}
          aria-controls={menuId}
          aria-label={open ? 'Close menu' : 'Open menu'}
          onClick={toggle}
        >
          <Icon name={open ? 'close' : 'menu'} size={22} strokeWidth={2} />
        </button>
      </div>
    </header>
  );
}
