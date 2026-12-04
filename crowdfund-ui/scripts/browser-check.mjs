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
  const visibleChoices = `[...document.querySelectorAll('.method-card, .method-pill')].filter((e) => e.offsetParent !== null && !e.closest('details:not([open])')).map((e) => e.textContent.trim())`;
  const mainBtn = `[...document.querySelectorAll('.donate-box button')].find((b) => b.textContent.trim() === 'Pay with mobile money')`;

  // 1. Fund whose owner has no payout number: one main button, nothing else.
  await go(`${BASE}/#/fund/${A}`);
  await waitFor(mainBtn);
  const fA = await js(`({ choices: ${visibleChoices}, other: !!__q('.donate-box .other-ways'), hint: __q('.pay-main-hint')?.textContent.trim() })`);
  check(S, 'fund (no payout number): one "Pay with mobile money" button, no separate Wave/AfriMoney/QMoney choices', fA.choices.length === 0 && !fA.other, JSON.stringify(fA));
  check(S, 'fund page: hint says the wallet is chosen on Modem Pay\'s page', /Modem Pay/.test(fA.hint ?? ''), fA.hint);
  check(S, 'fund page: no sideways scroll', !(await js('__overflow()')));
  await shot(`${S}-01-fund-main-button`);

  // 2. Main button -> sheet: amount, then "Pay D100 with mobile money" -> Modem Pay.
  await js(`${mainBtn}.click()`);
  await waitFor(`__q('.sheet .chip')`);
  await js(`__clickText('.sheet .chip', 'D100')`);
  await sleep(200);
  const sheetA = await js(`({ choices: ${visibleChoices}, btn: __q('.sheet button[type=submit]')?.textContent.trim(), numberShown: /\\+220|\\b8[0-9]{2} ?[0-9]{3} ?[0-9]{3}\\b/.test(__q('.sheet')?.textContent ?? '') })`);
  check(S, 'sheet: no separate wallet choices; button reads "Pay D100 with mobile money"', sheetA.choices.length === 0 && sheetA.btn === 'Pay D100 with mobile money', JSON.stringify(sheetA));
  check(S, 'sheet: no number shown to the donor', !sheetA.numberShown);
  check(S, 'sheet: no sideways scroll', !(await js('__overflow()')));
  await shot(`${S}-02-sheet-main`);
  await js(`__q('.sheet button[type=submit]').click()`);
  const host2 = await waitForHost('modempay.com');
  check(S, 'sheet: tapping Pay redirects to Modem Pay\'s checkout (wallet chosen there)', String(host2).endsWith('modempay.com'), String(host2));

  // 3. Fund with a payout number: main button, and "Other ways to pay" closed by default.
  await go(`${BASE}/#/fund/${B}`);
  await waitFor(mainBtn);
  const fB = await js(`({ choices: ${visibleChoices}, other: !!__q('.donate-box .other-ways'), open: __q('.donate-box .other-ways')?.open, summary: __q('.donate-box .other-ways summary')?.textContent.trim() })`);
  check(S, 'fund (with payout number): "Other ways to pay" link present and closed by default', fB.other && fB.open === false && fB.summary === 'Other ways to pay' && fB.choices.length === 0, JSON.stringify(fB));
  await shot(`${S}-03-fund-other-ways-closed`);
  await js(`__q('.donate-box .other-ways summary').click()`);
  await waitFor(`__q('.donate-box .other-ways').open`);
  const ow = await js(`[...document.querySelectorAll('.donate-box .other-ways button')].map((b) => b.textContent.trim())`);
  check(S, 'fund: opened "Other ways to pay" offers the owner\'s Wave number as a backup', ow.includes('Send to their Wave number'), JSON.stringify(ow));
  await shot(`${S}-04-fund-other-ways-open`);
  await js(`__clickText('.donate-box .other-ways button', 'Send to their Wave number')`);
  await waitFor(`__q('.sheet .other-ways')`);
  const sheetB = await js(`({ open: __q('.sheet .other-ways').open, checked: __q('.sheet .other-ways input:checked')?.value, btn: __q('.sheet button[type=submit]')?.textContent.trim() })`);
  check(S, 'backup: sheet opens with "Other ways to pay" open and Wave selected', sheetB.open === true && sheetB.checked === 'wave' && /^Continue/.test(sheetB.btn), JSON.stringify(sheetB));
  await js(`__clickText('.sheet .chip', 'D100')`);
  await js(`__clickText('.sheet button[type=submit]', 'Continue')`);
  await waitFor(`__q('.pay-box .pay-number')`);
  const num = await js(`__q('.pay-box .pay-number').textContent.trim()`);
  check(S, 'backup: owner-confirms flow still shows the owner\'s number and asks for the transaction ID', /871 234 567/.test(num) && !!(await js(`!!__q('#donation-txn')`)), num);
  await shot(`${S}-05-backup-transfer-step`);

  // 4. Home Donate card: fund without payout number, then fund with one.
  await go(`${BASE}/#/`);
  await waitFor(`__q('.donate-card-form select') && __q('.donate-card-form select').options.length >= 2`);
  await js(`__setVal(__q('.donate-card-form select'), '${A}')`);
  await sleep(600);
  await js(`__clickText('.amount-pill', 'D250')`);
  await sleep(200);
  const hA = await js(`({ choices: ${visibleChoices}, btn: __q('.donate-card-form button[type=submit]')?.textContent.trim(), disabled: __q('.donate-card-form button[type=submit]')?.disabled, other: !!__q('.donate-card .other-ways') })`);
  check(S, 'home card (no payout number): takes donations, one "Pay D250 with mobile money" button, no wallet choices', hA.btn === 'Pay D250 with mobile money' && hA.disabled === false && hA.choices.length === 0 && !hA.other, JSON.stringify(hA));
  check(S, 'home page: no sideways scroll', !(await js('__overflow()')));
  await js(`__q('.donate-card').scrollIntoView()`);
  await shot(`${S}-06-home-card`);
  await js(`__q('.donate-card-form button[type=submit]').click()`);
  const host6 = await waitForHost('modempay.com');
  check(S, 'home card: tapping Pay redirects to Modem Pay\'s checkout', String(host6).endsWith('modempay.com'), String(host6));

  await go(`${BASE}/#/`);
  await waitFor(`__q('.donate-card-form select') && __q('.donate-card-form select').options.length >= 2`);
  await js(`__setVal(__q('.donate-card-form select'), '${B}')`);
  await waitFor(`__q('.donate-card .other-ways')`);
  const hB = await js(`({ choices: ${visibleChoices}, open: __q('.donate-card .other-ways').open })`);
  check(S, 'home card (with payout number): "Other ways to pay" closed, no visible wallet choices', hB.open === false && hB.choices.length === 0, JSON.stringify(hB));
  await js(`__q('.donate-card .other-ways summary').click()`);
  await waitFor(`__q('.donate-card .other-ways').open`);
  await js(`[...document.querySelectorAll('.donate-card .other-ways .method-pill')].find((l) => l.textContent.includes('Wave')).querySelector('input').click()`);
  await js(`__clickText('.amount-pill', 'D100')`);
  await sleep(200);
  const hW = await js(`({ recipient: __q('.donate-card-recipient')?.textContent.trim(), btn: __q('.donate-card-form button[type=submit]')?.textContent.trim() })`);
  check(S, 'home card backup: Wave shows the owner\'s number, button "Continue with Wave"', /\+220 871 234 567/.test(hW.recipient) && hW.btn === 'Continue with Wave', JSON.stringify(hW));
  await shot(`${S}-07-home-card-other-ways`);

  // 5. No page presents Wave, AfriMoney or QMoney as separate choices.
  for (const page of ['/#/', '/#/browse', `/#/fund/${A}`, `/#/fund/${B}`, '/#/how-it-works', '/#/faq', '/#/about', '/#/terms']) {
    await send('Page.navigate', { url: 'about:blank' }); // load each page fresh, with nothing left open by earlier steps
    await sleep(200);
    await go(`${BASE}${page}`);
    await sleep(900);
    const sweep = await js(`({ choices: ${visibleChoices}, text: /(pay|give|donate|send) with (wave|afrimoney|qmoney)\\b|each fund shows the ones/i.test(document.querySelector('main')?.innerText ?? document.body.innerText) })`);
    check(S, `page ${page}: no separate Wave/AfriMoney/QMoney choices`, sweep.choices.length === 0 && !sweep.text, JSON.stringify(sweep));
  }

  // 6. Admin: record a simulated payout.
  await go(`${BASE}/#/admin`);
  await waitFor(`__q('input[type=email]')`);
  await js(`__setVal(__q('input[type=email]'), 'admin@example.test'); __setVal(__q('input[type=password]'), 'browser-admin-1'); __q('input[type=password]').form.requestSubmit()`);
  await waitFor(`__q('.admin-menu')`);
  await go(`${BASE}/#/admin/payouts`);
  await waitFor(`__q('.payout-fund')`);
  await js(`const f = __q('.payout-form'); __setVal(f.querySelector('input[type=number]'), '200'); __setVal(f.querySelectorAll('input')[1], 'Browser check (${S})'); f.requestSubmit()`);
  await waitFor(`__q('.alert-success')`);
  const pay = await js(`({ msg: __q('.alert-success').textContent.trim(), warn: __q('.alert-warning')?.textContent.trim() })`);
  check(S, 'admin: simulated payout recorded; page says real payouts need a business account and identity checks', pay.msg.includes('Simulated payout recorded') && /business account/.test(pay.warn) && /identity checks/.test(pay.warn), pay.msg);
  check(S, 'admin payouts: no sideways scroll', !(await js('__overflow()')));
  await shot(`${S}-08-admin-payouts`);

  // 7. Owner: My funds figures and "My payout numbers" on My account.
  await js(`sessionStorage.clear(); localStorage.setItem('crowdfund_user_session', ${JSON.stringify(JSON.stringify(seed.owner_session))})`);
  await go(`${BASE}/#/my-funds`);
  await send('Page.reload', { ignoreCache: true });
  await sleep(500);
  await go(`${BASE}/#/my-funds`);
  await waitFor(`__q('.my-fund-online')`);
  const owner = await js(`__q('.my-fund-online').textContent.trim()`);
  check(S, 'owner: My funds shows collected online, paid out and balance', /collected/.test(owner) && /paid out/.test(owner) && /balance/.test(owner), owner);
  await go(`${BASE}/#/account`);
  await waitFor(`[...document.querySelectorAll('.account-section-title')].some((h) => /payout numbers/.test(h.textContent))`);
  const acct = await js(`({ titles: [...document.querySelectorAll('.account-section-title')].map((h) => h.textContent.trim()), oldName: /mobile-money numbers/i.test(document.querySelector('main')?.innerText ?? '') })`);
  check(S, 'My account: section is called "My payout numbers"', acct.titles.includes('My payout numbers') && !acct.oldName, JSON.stringify(acct));
  check(S, 'my account: no sideways scroll', !(await js('__overflow()')));
  await shot(`${S}-09-my-account-payout-numbers`);
}

ws.close(); browser.kill(); await sleep(300); rmSync(profile, { recursive: true, force: true });
writeFileSync(join(OUT, 'results.json'), JSON.stringify(results, null, 2));
for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'} [${r.size}] ${r.name}${r.ok ? '' : '  -> ' + r.detail}`);
console.log(`${results.filter((r) => r.ok).length}/${results.length} passed`);
