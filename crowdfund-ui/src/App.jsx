import { lazy, Suspense, useEffect, useState } from 'react';
import { checkSession, useSession } from './auth';
import Footer from './components/Footer';
import Navbar from './components/Navbar';
import Home from './pages/Home';

// Every page but Home downloads only when first opened, so the homepage loads less code.
const About = lazy(() => import('./pages/About'));
const Account = lazy(() => import('./pages/Account'));
const Admin = lazy(() => import('./pages/Admin'));
const Browse = lazy(() => import('./pages/Browse'));
const Contact = lazy(() => import('./pages/Contact'));
const Faq = lazy(() => import('./pages/Faq'));
const Fund = lazy(() => import('./pages/Fund'));
const HowItWorks = lazy(() => import('./pages/HowItWorks'));
const Login = lazy(() => import('./pages/Login'));
const MyDonations = lazy(() => import('./pages/MyDonations'));
const MyFunds = lazy(() => import('./pages/MyFunds'));
const Privacy = lazy(() => import('./pages/Privacy'));
const Terms = lazy(() => import('./pages/Terms'));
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
 *   #/my-funds               Funds you started, and donations waiting for you to confirm
 *   #/my-donations           Donations you made while logged in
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
  '/my-donations': ['My donations · Crowdfund', () => <MyDonations />],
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
        <Suspense fallback={<div className="page-loading" role="status" aria-label="Loading" />}>{page}</Suspense>
      </main>
      <Footer session={session} />
    </div>
  );
}
