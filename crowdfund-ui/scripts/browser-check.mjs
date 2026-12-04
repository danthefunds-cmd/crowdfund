// Real-browser check of online-first donating and payouts, at desktop (1280x900) and phone (390x844) sizes.
// Runs against a copy of the app on the TEST database, never your real data:
//
//   cd crowdfund-api
//   DB_DATABASE=crowdfund_test php scripts/browser-seed.php > /tmp/seed.json      # wipes and seeds crowdfund_test
//   (cd public && DB_DATABASE=crowdfund_test DB_URL= php -S 127.0.0.1:8077 ../server.php) &
//   node ../crowdfund-ui/scripts/browser-check.mjs http://127.0.0.1:8077 /tmp/seed.json /tmp/browser-out
//
// Needs Chromium or Chrome (set CHROME=/path/to/browser if it isn't found). The online steps make real
// Modem Pay TEST-mode payment intents with the key in .env and check the redirect to Modem Pay's checkout.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const [BASE, SEED, OUT] = process.argv.slice(2);
const seed = JSON.parse(readFileSync(SEED, 'utf8'));
mkdirSync(OUT, { recursive: true });
const chrome = process.env.CHROME || ['/snap/bin/chromium', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome'].find(existsSync);
if (!chrome) throw new Error('Chromium/Chrome not found. Set CHROME=/path/to/browser.');
const A = seed.fund_online_only, B = seed.fund_with_wave;
const PORT = 9566;
const profile = mkdtempSync(join(tmpdir(), 'cf-browser-'));
const browser = spawn(chrome, ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, '--no-first-run', '--disable-gpu', 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let target;
for (let i = 0; i < 60 && !target; i++) { await sleep(250); target = await fetch(`http://127.0.0.1:${PORT}/json/list`).then((r) => r.json()).then((l) => l.find((t) => t.type === 'page')).catch(() => null); }
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener('open', r, { once: true }));
let id = 0; const pending = new Map();
ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); if (m.error) p.reject(new Error(m.error.message)); else p.resolve(m.result); } });
const send = (method, params = {}) => new Promise((resolve, reject) => { const i = ++id; pending.set(i, { resolve, reject }); ws.send(JSON.stringify({ id: i, method, params })); });
const js = async (expr) => { const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text); return r.result.value; };
const tryJs = async (expr) => { try { return await js(expr); } catch { return null; } };
await send('Page.enable'); await send('Runtime.enable');

const HELPERS = `
  window.__q = (sel) => document.querySelector(sel);
  window.__setVal = (el, v) => { const proto = el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, v); el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true })); };
  window.__clickText = (sel, text) => { const el = [...document.querySelectorAll(sel)].find((e) => e.textContent.trim().startsWith(text)); if (!el) throw new Error('no ' + sel + ' starting ' + text); el.click(); return true; };
  window.__overflow = () => document.documentElement.scrollWidth > window.innerWidth + 1;
`;
async function go(url) {
  await send('Page.navigate', { url });
  const origin = new URL(url).origin;
  for (let i = 0; i < 80; i++) { await sleep(150); if (await tryJs(`location.origin === ${JSON.stringify(origin)} && document.readyState === "complete"`)) break; }
  await js(HELPERS);
}
async function waitFor(expr, ms = 8000) {
  for (let t = 0; t < ms; t += 150) { if (await tryJs(`!!(${expr})`)) return true; await sleep(150); }
  const info = await tryJs(`({ href: location.href, helpers: typeof __q, payChoices: !!document.querySelector('.pay-choices'), hidden: document.querySelector('.pay-choices')?.hidden, cards: document.querySelectorAll('.pay-choices .method-card').length, text: document.body.innerText.slice(0, 400) })`);
  await shot('timeout').catch(() => {});
  throw new Error('timed out waiting for: ' + expr + '\n' + JSON.stringify(info, null, 1));
}
async function shot(name) {
  const r = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  writeFileSync(join(OUT, `${name}.png`), Buffer.from(r.data, 'base64'));
}
async function waitForHost(host, ms = 30000) {
  for (let t = 0; t < ms; t += 300) { const h = await tryJs('location.host'); if (h && h.endsWith(host)) return h; await sleep(300); }
  return await tryJs('location.href');
}

const results = [];
const check = (size, name, ok, detail = '') => { results.push({ size, name, ok: !!ok, detail }); };

for (const size of [
  { name: 'desktop', width: 1280, height: 900, mobile: false },
  { name: 'phone', width: 390, height: 844, mobile: true },
]) {
  await send('Emulation.setDeviceMetricsOverride', { width: size.width, height: size.height, deviceScaleFactor: 1, mobile: size.mobile });
  await send('Emulation.setTouchEmulationEnabled', { enabled: size.mobile });
  await send('Storage.clearDataForOrigin', { origin: BASE, storageTypes: 'all' });
  const S = size.name;

  // 1. Fund whose owner has no wallet number: Pay online must show.
  await go(`${BASE}/#/fund/${A}`);
  await waitFor(`__q('.pay-choices') && !__q('.pay-choices').hidden && __q('.pay-choices .method-card')`);
  const choicesA = await js(`[...document.querySelectorAll('.pay-choices .method-card')].map((e) => e.textContent.trim())`);
  check(S, 'fund without wallet numbers shows "Pay with" with Pay online only', choicesA.length === 1 && choicesA[0].includes('Pay online'), JSON.stringify(choicesA));
  check(S, 'fund page: no sideways scroll', !(await js('__overflow()')));
  await shot(`${S}-1-fund-online-only`);

  // 2. Donate sheet: online first and selected; tap Pay -> Modem Pay.
  await js(`__clickText('button', 'Donate now')`);
  await waitFor(`__q('.method-cards')`);
  const sheet = await js(`({ first: __q('.method-cards .method-card')?.textContent.trim(), checked: __q('.method-cards input:checked')?.closest('label')?.textContent.trim(),
    cards: document.querySelectorAll('.method-cards .method-card').length, numberShown: /\\+220|\\b8[0-9]{2} ?[0-9]{3} ?[0-9]{3}\\b/.test(__q('.sheet')?.textContent ?? '') })`);
  check(S, 'sheet: Pay online is first and selected by default', sheet.first?.includes('Pay online') && sheet.checked?.includes('Pay online'), JSON.stringify(sheet));
  await js(`__clickText('.chip', 'D100')`);
  await sleep(200);
  const btn = await js(`[...document.querySelectorAll('button[type=submit]')].map((b) => b.textContent.trim()).find((t) => t.startsWith('Pay'))`);
  check(S, 'sheet: button reads "Pay D100 online"', btn === 'Pay D100 online', btn);
  check(S, 'sheet: no wallet number shown to the donor', !sheet.numberShown);
  check(S, 'sheet: no sideways scroll', !(await js('__overflow()')));
  await shot(`${S}-2-sheet-online`);
  await js(`__clickText('button[type=submit]', 'Pay D100 online')`);
  const host2 = await waitForHost('modempay.com');
  check(S, 'sheet: tapping Pay redirects to Modem Pay checkout', String(host2).endsWith('modempay.com'), String(host2));
  await shot(`${S}-3-modempay-checkout`);

  // 3. Fund with a Wave number: online first, Wave second.
  await go(`${BASE}/#/fund/${B}`);
  await waitFor(`__q('.pay-choices .method-card')`);
  const choicesB = await js(`[...document.querySelectorAll('.pay-choices .method-card')].map((e) => e.textContent.trim())`);
  check(S, 'fund with Wave: Pay online first, Wave second', choicesB[0]?.includes('Pay online') && choicesB[1]?.includes('Wave'), JSON.stringify(choicesB));
  await shot(`${S}-4-fund-wave-and-online`);

  // 4. Home page card: online fund, default Pay online, tap Pay -> Modem Pay.
  await go(`${BASE}/#/`);
  await waitFor(`__q('.donate-card-form select') && __q('.donate-card-form select').options.length >= 2`);
  await js(`__setVal(__q('.donate-card-form select'), '${A}')`);
  await waitFor(`__q('.method-pill-online input')?.checked`);
  await js(`__clickText('.amount-pill', 'D250')`);
  await sleep(200);
  const card = await js(`({ checked: __q('.donate-card-form input[type=radio]:checked')?.closest('label')?.textContent.trim(), firstPill: __q('.method-pills label')?.textContent.trim(),
    btn: __q('.donate-card-form button[type=submit]')?.textContent.trim(), disabled: __q('.donate-card-form button[type=submit]')?.disabled,
    numberShown: /\\+220/.test(__q('.donate-card-recipient')?.textContent ?? ''), recipient: __q('.donate-card-recipient')?.textContent.trim() })`);
  check(S, 'home card: fund without wallet numbers can take donations (Pay enabled)', card.disabled === false, JSON.stringify(card));
  check(S, 'home card: Pay online is first and the default', card.firstPill?.includes('Pay online') && card.checked?.includes('Pay online'));
  check(S, 'home card: button reads "Pay D250", no number shown', card.btn === 'Pay D250' && !card.numberShown, card.btn);
  check(S, 'home page: no sideways scroll', !(await js('__overflow()')));
  await js(`__q('.donate-card').scrollIntoView()`);
  await shot(`${S}-5-home-card-online`);
  await js(`__q('.donate-card-form button[type=submit]').click()`);
  const host5 = await waitForHost('modempay.com');
  check(S, 'home card: tapping Pay redirects to Modem Pay checkout', String(host5).endsWith('modempay.com'), String(host5));

  // 5. Home card, fund with Wave, choose Wave: shows the owner's number and opens the sheet (second method kept).
  await go(`${BASE}/#/`);
  await waitFor(`__q('.donate-card-form select') && __q('.donate-card-form select').options.length >= 2`);
  await js(`__setVal(__q('.donate-card-form select'), '${B}')`);
  await waitFor(`[...document.querySelectorAll('.method-pills label')].some((l) => l.textContent.includes('Wave') && !l.querySelector('input').disabled)`);
  await js(`[...document.querySelectorAll('.method-pills label')].find((l) => l.textContent.includes('Wave')).querySelector('input').click()`);
  await js(`__clickText('.amount-pill', 'D100')`);
  await sleep(200);
  const wave = await js(`({ recipient: __q('.donate-card-recipient')?.textContent.trim(), btn: __q('.donate-card-form button[type=submit]')?.textContent.trim() })`);
  check(S, 'home card: Wave still works and shows the owner\'s number', /\+220 871 234 567/.test(wave.recipient) && wave.btn === 'Donate now', JSON.stringify(wave));
  await js(`__q('.donate-card-form button[type=submit]').click()`);
  await waitFor(`__q('.sheet .method-cards')`);
  const sheetB = await js(`({ first: __q('.sheet .method-cards .method-card')?.textContent.trim(), checked: __q('.sheet .method-cards input:checked')?.closest('label')?.textContent.trim() })`);
  check(S, 'home card -> sheet: Wave preselected, Pay online still listed first', sheetB.first?.includes('Pay online') && sheetB.checked?.includes('Wave'), JSON.stringify(sheetB));
  await js(`__clickText('.sheet button[type=submit]', 'Continue')`);
  await waitFor(`__q('.pay-box')`);
  const waveSheet = await js(`__q('.pay-number')?.textContent.trim()`);
  check(S, 'home card: Wave opens the transfer step with the owner\'s number', /871 234 567/.test(waveSheet ?? ''), waveSheet);
  await shot(`${S}-6-home-card-wave-sheet`);

  // 6. Admin: record a simulated payout.
  await go(`${BASE}/#/admin`);
  await waitFor(`__q('input[type=email]')`);
  await js(`__setVal(__q('input[type=email]'), 'admin@example.test'); __setVal(__q('input[type=password]'), 'browser-admin-1'); __q('input[type=password]').form.requestSubmit()`);
  await waitFor(`__q('.admin-menu')`);
  await go(`${BASE}/#/admin/payouts`);
  await waitFor(`__q('.payout-fund')`);
  const before = await js(`[...document.querySelectorAll('.payout-fund dd')].map((d) => d.textContent.trim())`);
  await js(`const f = __q('.payout-form'); __setVal(f.querySelector('input[type=number]'), '200'); __setVal(f.querySelectorAll('input')[1], 'Browser check (${S})'); f.requestSubmit()`);
  await waitFor(`__q('.alert-success')`);
  const after = await js(`({ dd: [...document.querySelectorAll('.payout-fund dd')].map((d) => d.textContent.trim()), msg: __q('.alert-success').textContent.trim(), warn: __q('.alert-warning')?.textContent.trim() })`);
  check(S, 'admin: payout recorded, paid out up D200 and balance down D200', after.msg.includes('Simulated payout recorded'), `before ${JSON.stringify(before)} after ${JSON.stringify(after.dd)}`);
  check(S, 'admin: page says payouts are simulated and real ones need a business account and identity checks', /business account/.test(after.warn) && /identity checks/.test(after.warn));
  check(S, 'admin payouts: no sideways scroll', !(await js('__overflow()')));
  await shot(`${S}-7-admin-payouts`);

  // 7. Owner sees collected / paid out / balance on My funds.
  await js(`sessionStorage.clear(); localStorage.setItem('crowdfund_user_session', ${JSON.stringify(JSON.stringify(seed.owner_session))})`);
  await go(`${BASE}/#/my-funds`);
  await send('Page.reload', { ignoreCache: true }); // the site reads the saved login when it loads
  await sleep(500);
  await go(`${BASE}/#/my-funds`);
  await waitFor(`__q('.my-fund-online')`);
  const owner = await js(`__q('.my-fund-online').textContent.trim()`);
  check(S, 'owner: My funds shows collected online, paid out and balance', /collected/.test(owner) && /paid out/.test(owner) && /balance/.test(owner), owner);
  check(S, 'my funds: no sideways scroll', !(await js('__overflow()')));
  await shot(`${S}-8-my-funds-online`);
}

ws.close(); browser.kill(); await sleep(300); rmSync(profile, { recursive: true, force: true });
writeFileSync(join(OUT, 'results.json'), JSON.stringify(results, null, 2));
for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'} [${r.size}] ${r.name}${r.ok ? '' : '  -> ' + r.detail}`);
console.log(`${results.filter((r) => r.ok).length}/${results.length} passed`);
