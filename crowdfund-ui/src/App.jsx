import { useEffect, useState } from 'react';
import { checkSession, endSession, useSession } from './auth';
import Icon from './components/Icon';
import Admin from './pages/Admin';
import Fund from './pages/Fund';
import HelpNow from './pages/HelpNow';
import Home from './pages/Home';
import Login from './pages/Login';
import Account from './pages/Account';
import MyFunds from './pages/MyFunds';
import Avatar from './components/Avatar';
import './App.css';

/**
 * Tiny hash router:
 *   #/                     home
 *   #/help                 Help Now (all funds)
 *   #/start                Help Now with the "Start a fund" form open
 *   #/fund/12              one fund
 *   #/login?next=/fund/12  log in / create account, then go back
 *   #/account              My account (your Wave / AfriMoney / QMoney numbers)
 *   #/my-funds             Funds you started, in every status
 *   #/admin                admin
 */
function readRoute() {
  const [path, query = ''] = (window.location.hash.replace(/^#/, '') || '/').split('?');
  return { path: path || '/', query: new URLSearchParams(query) };
}

function useRoute() {
  const [route, setRoute] = useState(readRoute);
  useEffect(() => {
    const onChange = () => {
      setRoute(readRoute());
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return route;
}

const TITLES = {
  '/': 'Crowdfund · The Gambia',
  '/help': 'Help Now · Crowdfund',
  '/start': 'Start a fund · Crowdfund',
  '/login': 'Log in · Crowdfund',
  '/account': 'My account · Crowdfund',
  '/my-funds': 'My funds · Crowdfund',
  '/admin': 'Admin · Crowdfund',
};

export default function App() {
  const { path, query } = useRoute();
  const session = useSession();
  const fundMatch = path.match(/^\/fund\/(\d+)$/);
  const isAdmin = path.startsWith('/admin');

  useEffect(() => {
    checkSession();
  }, []);

  useEffect(() => {
    if (!fundMatch) document.title = TITLES[path] ?? TITLES['/'];
  }, [path, fundMatch]);

  let page;
  if (fundMatch) page = <Fund id={fundMatch[1]} key={fundMatch[1]} />;
  else if (path === '/help') page = <HelpNow />;
  else if (path === '/start') page = <HelpNow startOpen />;
  else if (path === '/login') page = <Login next={query.get('next')} />;
  else if (path === '/account') page = <Account />;
  else if (path === '/my-funds') page = <MyFunds />;
  else if (isAdmin) page = <Admin path={path} query={query} />;
  else page = <Home />;

  return (
    <div className={`app ${fundMatch ? 'has-mobile-bar' : ''} ${isAdmin ? 'is-admin' : ''}`}>
      <header className="topbar">
        <div className="container topbar-inner">
          <a href="#/" className="brand" aria-label="Crowdfund home">
            <span className="brand-mark" aria-hidden="true">
              <Icon name="heart" size={18} strokeWidth={2.2} />
            </span>
            <span className="brand-name">Crowdfund</span>
          </a>
          <nav className="topnav">
            <a href="#/help" className={path === '/help' ? 'active' : ''}>
              Help Now
            </a>
            <a href="#/start" className="btn btn-primary btn-small">
              Start a fund
            </a>
            {session ? (
              <a href="#/account" className="account-link" aria-label="My account" title="My account">
                <Avatar name={session.user.name} size={36} />
              </a>
            ) : (
              <a href="#/login" className={path === '/login' ? 'active' : ''}>
                Log in
              </a>
            )}
          </nav>
        </div>
      </header>

      <main className="page">{page}</main>

      <footer className="footer">
        <div className="container footer-inner">
          <div className="footer-brand">
            <span className="brand-mark" aria-hidden="true">
              <Icon name="heart" size={16} strokeWidth={2.2} />
            </span>
            <span>Crowdfund · Helping each other across The Gambia</span>
          </div>
          <nav className="footer-links">
            <a href="#/help">Help Now</a>
            <a href="#/start">Start a fund</a>
            {session ? (
              <>
                <a href="#/my-funds">My funds</a>
                <a href="#/account">My account</a>
                <button type="button" className="footer-link-btn" onClick={endSession}>
                  Log out
                </button>
              </>
            ) : (
              <a href="#/login">Log in</a>
            )}
            <a href="#/admin">Admin</a>
          </nav>
        </div>
      </footer>
    </div>
  );
}
