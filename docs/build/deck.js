// Builds docs/Crowdfund_Presentation.pptx (12 slides) from the repository.
//   cd docs/build && npm install && node deck.js ../..
const fs = require('fs');
const path = require('path');
const pptxgen = require('pptxgenjs');

const ROOT = process.argv[2] || '../..';
const DIAG = path.join(ROOT, 'docs/diagrams');
const OUT = path.join(ROOT, 'docs/Crowdfund_Presentation.pptx');

// The site's own colours (crowdfund-ui/src/index.css)
const GREEN = '0D5C42';
const DARK = '13241C';
const YELLOW = 'F5C33B';
const SOFT = 'EBF1E4';
const MUTED = '5B6B62';
const WHITE = 'FFFFFF';
const HEAD = 'Cambria';
const BODY = 'Calibri';

// Real numbers from docs/TESTING.md (generated from a real test run)
const testing = fs.readFileSync(path.join(ROOT, 'docs/TESTING.md'), 'utf8');
const [, passed, total, methods, assertions] = testing.match(/\*\*(\d+) of (\d+) test cases passed\*\* \((\d+) test methods, (\d+) assertions\)/);
const areas = [...testing.split('## Summary by area')[1].split('## Test table')[0].matchAll(/^\| ([^|]+) \| (\d+) \| (\d+) \| (\d+) \|$/gm)]
  .map((m) => ({ name: m[1].trim(), cases: +m[2], failed: +m[4] }));
const defects = (testing.split('## Problems found')[1].match(/^\| D\d+ /gm) || []).length;
const [, uiPassed, uiTotal] = testing.match(/Result: (\d+) of (\d+) checks passed/) || [];
const mpTests = (areas.find((a) => a.name.startsWith('Modem Pay')) || {}).cases;
const endpoints = (fs.readFileSync(path.join(ROOT, 'docs/API.md'), 'utf8').match(/^\| `[A-Z]+` \| \[/gm) || []).length;

const pres = new pptxgen();
pres.layout = 'LAYOUT_16x9'; // 10 x 5.625 in
pres.title = 'Crowdfund: mobile-money crowdfunding for The Gambia';
pres.author = '[YOUR NAME]';
pres.theme = { headFontFace: HEAD, bodyFontFace: BODY };

const footerText = { text: 'Crowdfund · [YOUR NAME] · [MATRIC NUMBER]', options: { x: 0.5, y: 5.25, w: 6, h: 0.25, fontFace: BODY, fontSize: 9, color: MUTED } };
pres.defineSlideMaster({
  title: 'TITLE_DARK',
  background: { color: GREEN },
  objects: [
    { placeholder: { options: { name: 'title', type: 'title', x: 0.6, y: 1.5, w: 8.8, h: 1.3, fontFace: HEAD, fontSize: 44, bold: true, color: WHITE, valign: 'bottom', align: 'left', margin: 0 }, text: '' } },
    { placeholder: { options: { name: 'body', type: 'body', x: 0.6, y: 2.95, w: 8.8, h: 1.4, fontFace: BODY, fontSize: 20, color: 'DDE9DD', valign: 'top', margin: 0 }, text: '' } },
  ],
});
pres.defineSlideMaster({
  title: 'CLOSING_DARK',
  background: { color: GREEN },
  objects: [
    { placeholder: { options: { name: 'title', type: 'title', x: 0.6, y: 0.45, w: 8.8, h: 0.9, fontFace: HEAD, fontSize: 40, bold: true, color: WHITE, valign: 'top', align: 'left', margin: 0 }, text: '' } },
  ],
});
pres.defineSlideMaster({
  title: 'CONTENT',
  background: { color: WHITE },
  objects: [
    { placeholder: { options: { name: 'title', type: 'title', x: 0.5, y: 0.3, w: 9, h: 0.8, fontFace: HEAD, fontSize: 36, bold: true, color: GREEN, valign: 'middle', align: 'left', margin: 0 }, text: '' } },
    { text: footerText },
  ],
  slideNumber: { x: 9.0, y: 5.22, w: 0.5, h: 0.3, fontFace: BODY, fontSize: 9, color: MUTED, align: 'right' },
});

// ---- helpers
const txt = (slide, text, o) => slide.addText(text, { isTextBox: true, fontFace: BODY, fontSize: 15, color: DARK, margin: 0, valign: 'top', ...o });
const circle = (slide, x, y, label, d = 0.55, fill = YELLOW, color = DARK) => {
  slide.addShape(pres.shapes.OVAL, { x, y, w: d, h: d, fill: { color: fill }, line: { color: fill }, objectName: `circle ${label}` });
  slide.addText(label, { isTextBox: true, x, y, w: d, h: d, align: 'center', valign: 'middle', fontFace: HEAD, fontSize: d > 0.5 ? 18 : 14, bold: true, color, margin: 0 });
};
const card = (slide, x, y, w, h, name) => slide.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w, h, rectRadius: 0.08, fill: { color: SOFT }, line: { color: SOFT }, objectName: name });
const image = (slide, file, x, y, w, h, alt) => {
  const b = fs.readFileSync(path.join(DIAG, file));
  const iw = b.readUInt32BE(16), ih = b.readUInt32BE(20);
  const s = Math.min(w / iw, h / ih);
  const dw = iw * s, dh = ih * s;
  slide.addImage({ path: path.join(DIAG, file), x: x + (w - dw) / 2, y: y + (h - dh) / 2, w: dw, h: dh, altText: alt });
};
const placeholderShot = (slide, x, y, w, h, what) => {
  slide.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w, h, rectRadius: 0.06, fill: { color: 'FBF5E1' }, line: { color: 'C9A227', dashType: 'dash', width: 1.25 }, objectName: `screenshot ${what}` });
  slide.addText(`[INSERT SCREENSHOT: ${what}]`, { isTextBox: true, x: x + 0.15, y, w: w - 0.3, h, align: 'center', valign: 'middle', fontFace: BODY, fontSize: 13, bold: true, color: '7A4B00', margin: 0 });
};

// ---- 1 Title
{
  const s = pres.addSlide({ masterName: 'TITLE_DARK' });
  s.addText('Crowdfund', { placeholder: 'title' });
  s.addText([
    { text: 'Crowdfunding for The Gambia with one button: Pay with mobile money', options: { breakLine: true } },
    { text: '[YOUR NAME] · [MATRIC NUMBER]', options: { fontSize: 16, color: YELLOW } },
  ], { placeholder: 'body' });
  txt(s, 'React · Laravel API · MySQL', { x: 0.6, y: 0.6, w: 6, h: 0.5, valign: 'middle', fontSize: 16, color: YELLOW });
  s.addNotes('Crowdfund is a crowdfunding website for The Gambia. People start a fund; donors tap one button, Pay with mobile money, and choose Wave, AfriMoney or QMoney on Modem Pay\'s page (test mode for now). Sending money to the owner\'s own number is kept as a backup. Only confirmed donations count.');
}

// ---- 2 Problem
{
  const s = pres.addSlide({ masterName: 'CONTENT' });
  s.addText('The problem', { placeholder: 'title' });
  txt(s, 'Today, appeals for medical bills, school fees and funerals go round WhatsApp and Facebook with a phone number. Donors pay with mobile money.', { x: 0.5, y: 1.2, w: 9, h: 0.6, fontSize: 15, color: MUTED });
  const items = [
    ['1', 'No visible progress', 'Donors can\'t see how much has been raised or whether an appeal is genuine.'],
    ['2', 'No shared record', 'Organisers can\'t show who gave what, so accountability is hard.'],
    ['3', 'Wrong tools', 'Big crowdfunding sites are built for bank cards and bank payouts, not Gambian wallets.'],
    ['4', 'No way to verify', 'Wave, AfriMoney and QMoney offer no public check of a transaction.'],
  ];
  items.forEach(([n, h, t], i) => {
    const x = 0.5 + (i % 2) * 4.6, y = 1.95 + Math.floor(i / 2) * 1.6;
    card(s, x, y, 4.4, 1.45, `problem ${n}`);
    circle(s, x + 0.2, y + 0.25, n);
    txt(s, h, { x: x + 0.95, y: y + 0.2, w: 3.3, h: 0.35, fontFace: HEAD, fontSize: 17, bold: true, color: GREEN });
    txt(s, t, { x: x + 0.95, y: y + 0.6, w: 3.3, h: 0.65, fontSize: 14 });
  });
  s.addNotes('Four problems: no visible progress, no shared record, international platforms that do not fit Gambian wallets, and no public way to verify a wallet payment. The last one shapes the whole design.');
}

// ---- 3 Solution
{
  const s = pres.addSlide({ masterName: 'CONTENT' });
  s.addText('The solution', { placeholder: 'title' });
  const steps = [
    ['1', 'Start a fund', 'An admin approves it before it goes live'],
    ['2', 'Donor pays', 'One button: Pay with mobile money; wallet chosen on Modem Pay'],
    ['3', 'It is confirmed', 'By Modem Pay\'s signed webhook (backup route: by the owner)'],
    ['4', 'Payouts', 'Online money per fund: collected, paid out, balance'],
  ];
  steps.forEach(([n, h, t], i) => {
    const x = 0.5 + i * 2.3;
    card(s, x, 1.3, 2.1, 2.6, `step ${n}`);
    circle(s, x + 0.2, 1.45, n);
    txt(s, h, { x: x + 0.2, y: 2.1, w: 1.75, h: 0.4, fontFace: HEAD, fontSize: 15, bold: true, color: GREEN });
    txt(s, t, { x: x + 0.2, y: 2.6, w: 1.75, h: 1.2, fontSize: 13 });
  });
  s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: 0.5, y: 4.15, w: 9, h: 0.85, rectRadius: 0.08, fill: { color: GREEN }, line: { color: GREEN }, objectName: 'key message' });
  txt(s, [
    { text: 'Test mode: no real money, payouts simulated. ', options: { bold: true, color: YELLOW } },
    { text: 'Backup payments to the owner are verified by hand: the wallets offer no public check.', options: { color: WHITE } },
  ], { x: 0.75, y: 4.15, w: 8.5, h: 0.85, valign: 'middle', fontSize: 14 });
  s.addNotes('There is one main button, Pay with mobile money: the donor picks a fund and an amount, taps it and chooses Wave, AfriMoney or QMoney on Modem Pay\'s page, without seeing any number. Sending money to the owner\'s own number is a backup behind a closed Other ways to pay link. Only confirmed donations count, and each transaction ID can be used only once.');
}

// ---- 4 Users and requirements
{
  const s = pres.addSlide({ masterName: 'CONTENT' });
  s.addText('Users and key requirements', { placeholder: 'title' });
  const cols = [
    ['Visitor / donor', ['Browse and search funds', 'Pay with mobile money (one button, test mode)', 'Backup: send to the owner\'s number']],
    ['Fund owner', ['Save 9-digit payout numbers', 'Start a fund with photo and goal', 'Confirm or reject donations']],
    ['Admin', ['Approve, hide and show funds', 'Reports and suspensions', 'Record payouts (simulated)']],
  ];
  cols.forEach(([h, list], i) => {
    const x = 0.5 + i * 3.05;
    card(s, x, 1.3, 2.85, 2.45, `users ${h}`);
    txt(s, h, { x: x + 0.2, y: 1.45, w: 2.5, h: 0.4, fontFace: HEAD, fontSize: 17, bold: true, color: GREEN });
    txt(s, list.map((t, j) => ({ text: t, options: { bullet: true, breakLine: j < list.length - 1 } })), { x: x + 0.2, y: 1.95, w: 2.5, h: 1.7, fontSize: 14, paraSpaceAfter: 4 });
  });
  txt(s, [
    { text: 'Rules every test checks: ', options: { bold: true, color: GREEN } },
    { text: 'a transaction ID is used only once anywhere · only confirmed donations count · every status change is logged (who, when, old and new status) · numbers follow PURA\'s 9-digit plan.' },
  ], { x: 0.5, y: 4.0, w: 9, h: 0.9, fontSize: 14 });
  s.addNotes('Three kinds of user. The full SRS in the report has 14 functional and 7 non-functional requirements, each with an acceptance criterion linked to the tests.');
}

// ---- 5 Design
{
  const s = pres.addSlide({ masterName: 'CONTENT' });
  s.addText('System design', { placeholder: 'title' });
  image(s, 'use-case.png', 0.5, 1.25, 2.6, 3.4, 'Use case diagram');
  image(s, 'class.png', 3.25, 1.25, 3.3, 3.4, 'Class diagram');
  image(s, 'erd.png', 6.7, 1.25, 2.8, 3.4, 'Entity relationship diagram');
  ['Use case', 'Class diagram', 'ERD (generated from the database)'].forEach((t, i) =>
    txt(s, t, { x: [0.5, 3.25, 6.7][i], y: 4.7, w: [2.6, 3.3, 2.8][i], h: 0.3, align: 'center', fontSize: 12, color: MUTED }));
  s.addNotes('The four mandatory artefacts are the use case diagram, user stories, the class diagram and the ERD. Six more were added: architecture, navigation, two sequence diagrams, state diagrams and eight wireframes. The ERD is generated from MySQL itself, so it matches the migrations exactly.');
}

// ---- 6 Architecture
{
  const s = pres.addSlide({ masterName: 'CONTENT' });
  s.addText('Architecture', { placeholder: 'title' });
  image(s, 'architecture.png', 0.4, 1.15, 3.6, 3.95, 'System architecture');
  const rows = [
    ['R', 'React 19 site', 'fetch + JSON with a Sanctum bearer token'],
    ['L', 'Laravel 13 API', `${endpoints} endpoints: validation, roles, rate limits, gzip`],
    ['M', 'MySQL 8.4', 'unique transaction IDs, foreign keys, transactions'],
    ['1', 'One address', 'site and API served together; shared through a Cloudflare tunnel'],
  ];
  rows.forEach(([n, h, t], i) => {
    const y = 1.3 + i * 0.95;
    circle(s, 4.4, y, n, 0.5, GREEN, WHITE);
    txt(s, h, { x: 5.1, y: y - 0.02, w: 4.4, h: 0.35, fontFace: HEAD, fontSize: 16, bold: true, color: GREEN });
    txt(s, t, { x: 5.1, y: y + 0.34, w: 4.4, h: 0.45, fontSize: 14 });
  });
  s.addNotes('The browser runs the React site, which calls the Laravel API with JSON and a bearer token. Laravel checks the user and role, validates input and uses Eloquent to read and write MySQL. Rules that must never break are also enforced by the database.');
}

// ---- 7 Features
{
  const s = pres.addSlide({ masterName: 'CONTENT' });
  s.addText('What was built', { placeholder: 'title' });
  const f = [
    ['9-digit numbers', 'Africell 87, QCell 83, Comium 86, Gamcel 7-digit; AfriMoney needs 87, QMoney 83'],
    ['Unique transaction IDs', 'Checked across all donations, ignoring spaces and case; enforced by MySQL too'],
    ['Owner confirms', '"Donations waiting for you" with Confirm / Reject and a full status history'],
    ['Admin area', 'Overview, users, funds, donations, tips and reports'],
    ['Fast on slow links', 'WebP photos, gzip, long caching, pages loaded on demand'],
    ['One payment button', 'Pay with mobile money (Modem Pay, test); wallet chosen there'],
  ];
  f.forEach(([h, t], i) => {
    const x = 0.5 + (i % 3) * 3.05, y = 1.25 + Math.floor(i / 3) * 1.85;
    card(s, x, y, 2.85, 1.65, `feature ${h}`);
    circle(s, x + 0.2, y + 0.2, String(i + 1), 0.45);
    txt(s, h, { x: x + 0.8, y: y + 0.22, w: 1.95, h: 0.45, fontFace: HEAD, fontSize: 15, bold: true, color: GREEN, valign: 'middle' });
    txt(s, t, { x: x + 0.2, y: y + 0.8, w: 2.5, h: 0.8, fontSize: 13 });
  });
  s.addNotes('Six highlights. One button, Pay with mobile money, on every live fund and in the home Donate card, with the wallet chosen on Modem Pay\'s page; each fund keeps a payout record (collected, paid out, balance); payouts are simulated. Modem Pay is built for test mode only. The automated tests use simulated Modem Pay responses, and on 4 December 2026 it was tested end-to-end once against Modem Pay\'s test service, not live: Modem Pay\'s signed webhook confirmed a D100 test donation. Sending money to the owner\'s own number stays as a backup with the owner-confirms flow.');
}

// ---- 8 Verification
{
  const s = pres.addSlide({ masterName: 'CONTENT' });
  s.addText('How a donation is verified', { placeholder: 'title' });
  image(s, 'donation-states.png', 0.4, 1.2, 5.2, 3.6, 'Donation status diagram');
  card(s, 5.9, 1.3, 3.6, 3.4, 'verification notes');
  txt(s, [
    { text: '"Confirm only after you see this payment in your wallet."', options: { italic: true, bold: true, color: GREEN, breakLine: true } },
    { text: ' ', options: { breakLine: true, fontSize: 8 } },
    { text: 'Only a Pending donation can change, once', options: { bullet: true, breakLine: true } },
    { text: 'The change and its log line are saved in one database transaction', options: { bullet: true, breakLine: true } },
    { text: 'Owners can act only on their own funds; admins through the admin area', options: { bullet: true } },
  ], { x: 6.1, y: 1.5, w: 3.2, h: 3.1, fontSize: 14, paraSpaceAfter: 6 });
  s.addNotes('Each donation starts Pending. The owner, or an admin, confirms or rejects it. Modem Pay payments are confirmed by its signed webhook instead; that worked in one end-to-end test against Modem Pay\'s test service, and the automated tests cover it with simulated responses. Because the update only matches a Pending row, two people can never both act on the same donation.');
}

// ---- 9 Demo screenshots
{
  const s = pres.addSlide({ masterName: 'CONTENT' });
  s.addText('Demo', { placeholder: 'title' });
  const shots = ['home Donate card: Pay with mobile money', 'fund page: one button, Other ways to pay closed', 'My funds: online money and waiting donations', 'admin Payouts page'];
  shots.forEach((t, i) => placeholderShot(s, 0.5 + (i % 2) * 4.6, 1.2 + Math.floor(i / 2) * 2.0, 4.4, 1.8, t));
  s.addNotes('Live demo: donate online from the home card (straight to Modem Pay\'s test checkout), then a mobile-money donation with a transaction ID, try the same ID again, confirm it as the owner and watch the total go up, then record a simulated payout as admin.');
}

// ---- 10 Testing
{
  const s = pres.addSlide({ masterName: 'CONTENT' });
  s.addText('Testing', { placeholder: 'title' });
  txt(s, `${passed}/${total}`, { x: 0.5, y: 1.25, w: 3.4, h: 0.95, fontFace: HEAD, fontSize: 48, bold: true, color: GREEN, valign: 'middle' });
  txt(s, 'test cases passed', { x: 0.5, y: 2.2, w: 3.2, h: 0.35, fontSize: 15, color: MUTED });
  txt(s, [
    { text: `${methods} test methods · ${assertions} assertions`, options: { breakLine: true } },
    { text: `Browser check: ${uiPassed}/${uiTotal} (desktop + phone)`, options: { breakLine: true } },
    { text: 'Modem Pay: simulated in tests, plus 1 real test-mode payment', options: { breakLine: true } },
    { text: `${defects} real failures found, fixed and retested`, options: { bold: true, color: GREEN } },
  ], { x: 0.5, y: 2.75, w: 3.3, h: 2.1, fontSize: 14, paraSpaceAfter: 6 });
  const shown = areas.filter((a) => a.name !== 'Site');
  s.addChart(pres.charts.BAR, [{ name: 'Test cases', labels: shown.map((a) => a.name), values: shown.map((a) => a.cases) }], {
    x: 4.0, y: 1.15, w: 5.5, h: 3.95, barDir: 'bar', chartColors: [GREEN],
    showTitle: true, title: 'Test cases by area (all passing)', titleFontFace: '+mn-lt', titleFontSize: 13, titleColor: DARK,
    showValue: true, dataLabelPosition: 'outEnd', dataLabelFontSize: 10, dataLabelColor: DARK, dataLabelFontFace: '+mn-lt',
    catAxisLabelFontSize: 10, catAxisLabelColor: MUTED, catAxisLabelFontFace: '+mn-lt', catAxisOrientation: 'maxMin',
    valAxisHidden: true, valGridLine: { style: 'none' }, catGridLine: { style: 'none' }, showLegend: false,
  });
  s.addNotes(`Every requirement has an automated test. Tests run on their own database, so real data is never touched. In the automated tests Modem Pay's responses are simulated, so the ${mpTests} Modem Pay tests check our handling of Modem Pay. A real browser check at desktop and phone sizes passed ${uiPassed} of ${uiTotal} checks, including real redirects to Modem Pay\'s test checkout and recording a payout. Separately, one real test-mode payment went through Modem Pay's test service end to end. The test table in the report lists expected and actual results, plus the ${defects} failures met during the project, three of them during that real payment, and how each was fixed.`);
}

// ---- 11 Limitations
{
  const s = pres.addSlide({ masterName: 'CONTENT' });
  s.addText('Limitations', { placeholder: 'title' });
  const l = [
    ['Manual verification', 'Totals are only as honest as the owner who confirms them'],
    ['No wallet API', 'Wave, AfriMoney and QMoney can\'t be checked automatically'],
    ['Modem Pay: test mode only', 'One real test payment; failures and live mode not tried'],
    ['Local hosting', 'Runs on a laptop; the tunnel address changes on restart'],
    ['No notifications', 'Owners aren\'t alerted when a donation is waiting'],
    ['Payouts simulated', 'Real ones need a business account and identity checks'],
  ];
  l.forEach(([h, t], i) => {
    const x = 0.5 + (i % 2) * 4.6, y = 1.25 + Math.floor(i / 2) * 1.25;
    card(s, x, y, 4.4, 1.1, `limitation ${h}`);
    txt(s, h, { x: x + 0.25, y: y + 0.15, w: 3.9, h: 0.35, fontFace: HEAD, fontSize: 15, bold: true, color: GREEN });
    txt(s, t, { x: x + 0.25, y: y + 0.55, w: 3.9, h: 0.45, fontSize: 13 });
  });
  s.addNotes('The biggest limitation is that backup payments sent straight to the owner are verified by hand, because the wallets do not offer a public way to check a payment. Online payments are in test mode and payouts are only recorded: real payouts would need a Modem Pay business account and identity checks of fund owners.');
}

// ---- 12 Future work
{
  const s = pres.addSlide({ masterName: 'CLOSING_DARK' });
  s.addText('Future work', { placeholder: 'title' });
  const fw = ['Real payouts: Modem Pay business account + identity checks', 'Wallet verification APIs (Wave, AfriMoney, QMoney)', 'SMS / WhatsApp alerts for owners and donors', 'Permanent hosting with HTTPS and backups', 'Owner identity checks for large funds'];
  fw.forEach((t, i) => {
    const y = 1.6 + i * 0.6;
    circle(s, 0.6, y, String(i + 1), 0.45);
    txt(s, t, { x: 1.25, y, w: 8, h: 0.45, valign: 'middle', fontSize: 17, color: WHITE });
  });
  txt(s, 'Thank you · Questions?', { x: 0.6, y: 4.75, w: 8.8, h: 0.5, fontFace: HEAD, fontSize: 22, bold: true, color: YELLOW });
  s.addNotes('Next steps would make verification automatic and take Modem Pay live, after testing failed and cancelled payments against its test service. Thank you; I am happy to show any part of the code.');
}

pres.writeFile({ fileName: OUT }).then(() => console.log(`Wrote ${OUT}: 12 slides; ${passed}/${total} tests, ${endpoints} endpoints, ${defects} failures from the docs`));
