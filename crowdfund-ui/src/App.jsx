import { useEffect, useState } from 'react';
import { checkSession, useSession } from './auth';
import Footer from './components/Footer';
import Navbar from './components/Navbar';
import About from './pages/About';
import Account from './pages/Account';
import Admin from './pages/Admin';
import Browse from './pages/Browse';
import Contact from './pages/Contact';
import Faq from './pages/Faq';
import Fund from './pages/Fund';
import Home from './pages/Home';
import HowItWorks from './pages/HowItWorks';
import Login from './pages/Login';
import MyFunds from './pages/MyFunds';
import Privacy from './pages/Privacy';
import Terms from './pages/Terms';
import './App.css';

/**
 * Tiny hash router:
 *   #/                       home
 *   #/browse?q=&category=    Browse funds (#/help still works for old links)
 *   #/start                  Browse funds with the "Start a fund" form open
 *   #/fund/12                one fund
 *   #/how-it-works, #/about, #/contact, #/faq, #/terms, #/privacy
 *   #/login?next=/fund/12    log in / create account, then go back
 *   #/account                My account (your Wave / AfriMoney / QMoney numbers)
 *   #/my-funds               Funds you started, in every status
 *   #/admin                  admin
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

/** path -> [page title, render]. Fund and admin pages are handled separately. */
const PAGES = {
  '/': ['Crowdfund · The Gambia', () => <Home />],
  '/browse': ['Browse funds · Crowdfund', (q) => <Browse query={q} key={`browse?${q}`} />],
  '/help': ['Browse funds · Crowdfund', (q) => <Browse query={q} key={`help?${q}`} />],
  '/start': ['Start a fund · Crowdfund', () => <Browse startOpen />],
  '/how-it-works': ['How it works · Crowdfund', () => <HowItWorks />],
  '/about': ['About · Crowdfund', () => <About />],
  '/contact': ['Contact · Crowdfund', () => <Contact />],
  '/faq': ['FAQ · Crowdfund', () => <Faq />],
  '/terms': ['Terms of use · Crowdfund', () => <Terms />],
  '/privacy': ['Privacy policy · Crowdfund', () => <Privacy />],
  '/login': ['Log in · Crowdfund', (q) => <Login next={q.get('next')} />],
  '/account': ['My account · Crowdfund', () => <Account />],
  '/my-funds': ['My funds · Crowdfund', () => <MyFunds />],
};

export default function App() {
  const { path, query } = useRoute();
  const session = useSession();
  const fundMatch = path.match(/^\/fund\/(\d+)$/);
  const isAdmin = path.startsWith('/admin');
  const known = PAGES[path];

  useEffect(() => {
    checkSession();
  }, []);

  useEffect(() => {
    if (fundMatch) return; // the fund page sets its own title
    document.title = isAdmin ? 'Admin · Crowdfund' : (known?.[0] ?? PAGES['/'][0]);
  }, [path, fundMatch, isAdmin, known]);

  let page;
  if (fundMatch) page = <Fund id={fundMatch[1]} key={fundMatch[1]} />;
  else if (isAdmin) page = <Admin path={path} query={query} />;
  else page = (known ?? PAGES['/'])[1](query);

  return (
    <div className={`app ${fundMatch ? 'has-mobile-bar' : ''} ${isAdmin ? 'is-admin' : ''}`}>
      <a href="#main" className="skip-link" onClick={(e) => { e.preventDefault(); document.getElementById('main')?.focus(); }}>
        Skip to content
      </a>
      <Navbar path={path} session={session} />
      <main className="page" id="main" tabIndex={-1}>
        {page}
      </main>
      <Footer session={session} />
    </div>
  );
}
