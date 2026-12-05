// Builds docs/Crowdfund_Project_Report.docx from facts in the repository.
//   cd docs/build && npm install && node report.js ../..
const fs = require('fs');
const path = require('path');
const {
  AlignmentType, BorderStyle, Document, Footer, HeadingLevel, ImageRun, LevelFormat, Packer, PageBreak,
  PageNumber, PageOrientation, Paragraph, ShadingType, Table, TableCell, TableOfContents, TableRow, TextRun,
  WidthType, VerticalAlign,
} = require('docx');

const ROOT = process.argv[2];
const DIAG = path.join(ROOT, 'docs/diagrams');
const OUT = path.join(ROOT, 'docs/Crowdfund_Project_Report.docx');

const FONT = 'Arial';
const PORTRAIT_W = 9026; // A4 width minus 1" margins, in DXA
const LANDSCAPE_W = 13958;
const GREEN = '1F4D3A';
const GREY = 'F2F2F2';

// ---------------------------------------------------------------------------------------------
// Inline text: **bold**, `code`
function runs(text, base = {}) {
  const out = [];
  const re = /(\*\*[^*]+\*\*|`[^`]+`)/g;
  let last = 0;
  let m;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(new TextRun({ text: text.slice(last, m.index), ...base }));
    const t = m[0];
    if (t.startsWith('**')) out.push(new TextRun({ text: t.slice(2, -2), bold: true, ...base }));
    else out.push(new TextRun({ text: t.slice(1, -1), font: 'Consolas', size: (base.size ?? 22) - 2, ...base, }));
    last = m.index + t.length;
  }
  if (last < text.length) out.push(new TextRun({ text: text.slice(last), ...base }));
  return out;
}

const P = (text, opts = {}) => new Paragraph({ children: runs(text, opts.run), spacing: { after: 120, line: 300 }, ...opts.para });
const H1 = (text) => new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun(text)], pageBreakBefore: true });
const H1first = (text) => new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun(text)] });
const H2 = (text) => new Paragraph({ heading: HeadingLevel.HEADING_2, children: [new TextRun(text)] });
const H3 = (text) => new Paragraph({ heading: HeadingLevel.HEADING_3, children: [new TextRun(text)] });
const bullets = (items, level = 0) => items.map((t) => new Paragraph({ numbering: { reference: 'bullets', level }, children: runs(t), spacing: { after: 60, line: 280 } }));
let listInstance = 0;
const numbered = (items, ref = 'numbers') => { listInstance += 1; const inst = listInstance; return items.map((t) => new Paragraph({ numbering: { reference: ref, level: 0, instance: inst }, children: runs(t), spacing: { after: 60, line: 280 } })); };
const code = (lines) => lines.map((l, i) => new Paragraph({
  children: [new TextRun({ text: l || ' ', font: 'Consolas', size: 17 })],
  shading: { type: ShadingType.CLEAR, color: 'auto', fill: GREY },
  spacing: { after: i === lines.length - 1 ? 160 : 0, line: 240 },
  indent: { left: 200, right: 200 },
}));

const screenshots = [];
function shot(what) {
  screenshots.push(what);
  return new Paragraph({
    children: [new TextRun({ text: `[INSERT SCREENSHOT: ${what}]`, bold: true, color: '7A4B00' })],
    alignment: AlignmentType.CENTER,
    shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'FFF6DB' },
    border: { top: { style: BorderStyle.DASHED, size: 6, color: 'C9A227' }, bottom: { style: BorderStyle.DASHED, size: 6, color: 'C9A227' },
      left: { style: BorderStyle.DASHED, size: 6, color: 'C9A227' }, right: { style: BorderStyle.DASHED, size: 6, color: 'C9A227' } },
    spacing: { before: 200, after: 200 },
  });
}

let figNo = 0;
let tabNo = 0;
const figures = [];
function pngSize(file) {
  const b = fs.readFileSync(file);
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20), data: b };
}
function figure(file, caption, maxW = 600, maxH = 800) {
  const { w, h, data } = pngSize(path.join(DIAG, file));
  const scale = Math.min(maxW / w, maxH / h);
  figNo += 1;
  figures.push(`Figure ${figNo}: ${caption}`);
  return [
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 120, after: 60 }, keepNext: true,
      children: [new ImageRun({ type: 'png', data, transformation: { width: Math.round(w * scale), height: Math.round(h * scale) },
        altText: { title: caption, description: caption, name: file } })] }),
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 200 }, children: [new TextRun({ text: `Figure ${figNo}: ${caption}`, italics: true, size: 20 })] }),
  ];
}

const border = { style: BorderStyle.SINGLE, size: 4, color: 'BFBFBF' };
const borders = { top: border, bottom: border, left: border, right: border };
function table(headers, rows, widths, caption, opts = {}) {
  const total = widths.reduce((a, b) => a + b, 0);
  const size = opts.size ?? 19;
  const mk = (text, header) => new TableCell({
    borders,
    width: { size: widths[0], type: WidthType.DXA },
    shading: header ? { type: ShadingType.CLEAR, color: 'auto', fill: 'DCE8E1' } : undefined,
    margins: { top: 60, bottom: 60, left: 100, right: 100 },
    verticalAlign: VerticalAlign.TOP,
    children: String(text).split('\n').map((line) => new Paragraph({ spacing: { after: 0, line: 252 }, children: runs(line, { size, bold: header || undefined }) })),
  });
  const trows = [
    new TableRow({ tableHeader: true, children: headers.map((h, i) => { const c = mk(h, true); c.options = c.options; return withWidth(c, widths[i], h, true, size); }) }),
    ...rows.map((r) => new TableRow({ cantSplit: true, children: r.map((v, i) => withWidth(null, widths[i], v, false, size)) })),
  ];
  const out = [];
  if (caption) {
    tabNo += 1;
    out.push(new Paragraph({ spacing: { before: 160, after: 80 }, keepNext: true, children: [new TextRun({ text: `Table ${tabNo}: ${caption}`, italics: true, size: 20 })] }));
  }
  out.push(new Table({ width: { size: total, type: WidthType.DXA }, columnWidths: widths, rows: trows }));
  out.push(new Paragraph({ spacing: { after: 120 }, children: [] }));
  return out;
}
function withWidth(_c, width, text, header, size) {
  return new TableCell({
    borders,
    width: { size: width, type: WidthType.DXA },
    shading: header ? { type: ShadingType.CLEAR, color: 'auto', fill: 'DCE8E1' } : undefined,
    margins: { top: 60, bottom: 60, left: 100, right: 100 },
    children: String(text).split('\n').map((line) => new Paragraph({ spacing: { after: 0, line: 252 }, children: runs(line, { size, ...(header ? { bold: true } : {}) }) })),
  });
}

// ---------------------------------------------------------------------------------------------
// Test results, read from docs/TESTING.md (generated from a real run)
const testingMd = fs.readFileSync(path.join(ROOT, 'docs/TESTING.md'), 'utf8');
const runLine = (k) => (testingMd.match(new RegExp(`\\| ${k} \\| (.+) \\|`)) || [])[1];
const runWhen = runLine('Run');
const runResult = (runLine('Result') || '').replace(/\*\*/g, '');
const runEnv = runLine('Environment');
const testRows = [];
for (const m of testingMd.matchAll(/^\| \*\*([A-Z]+-\d+)\*\*<br>`([^`]+)` \| (.+?) \| (.+?) \| (.+?) \| (Pass|\*\*Fail\*\*) \|$/gm)) {
  testRows.push([m[1], m[3], m[4], m[5], m[6].replace(/\*\*/g, '')]);
}
const areaRows = [];
const areaBlock = testingMd.split('## Summary by area')[1].split('## Test table')[0];
for (const m of areaBlock.matchAll(/^\| ([^|]+) \| (\d+) \| (\d+) \| (\d+) \|$/gm)) areaRows.push([m[1].trim(), m[2], m[3], m[4]]);
const defectRows = [];
const defBlock = testingMd.split('## Problems found, fixes and retests')[1].split('## What these tests')[0];
for (const m of defBlock.matchAll(/^\| (D\d+) \| (.+?) \| (.+?) \| (.+?) \| (.+?) \| (.+?) \|$/gm)) defectRows.push(m.slice(1, 7));
if (testRows.length < 60) throw new Error(`Only ${testRows.length} test rows parsed from TESTING.md`);

// ---------------------------------------------------------------------------------------------
const C = []; // main portrait content (before the landscape design pages)

// ---- Cover
const cover = [
  new Paragraph({ spacing: { before: 2400 }, alignment: AlignmentType.CENTER, children: [new TextRun({ text: 'CROWDFUND', bold: true, size: 56, color: GREEN, font: FONT })] }),
  new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 600 }, children: [new TextRun({ text: 'A mobile-money crowdfunding website for The Gambia', size: 32, font: FONT })] }),
  new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 1200 }, children: [new TextRun({ text: 'Project Report', size: 28, bold: true, font: FONT })] }),
  ...[['Student', '[YOUR NAME]'], ['Matric number', '[MATRIC NUMBER]'], ['Programme / Department', '[PROGRAMME / DEPARTMENT]'], ['Institution', '[INSTITUTION]'], ['Supervisor', '[SUPERVISOR NAME]'], ['Date', 'December 2026']].map(([k, v]) =>
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 160 }, children: [new TextRun({ text: `${k}: `, size: 24, font: FONT }), new TextRun({ text: v, bold: true, size: 24, font: FONT })] })),
];

// ---- Contents
C.push(new Paragraph({ spacing: { after: 200 }, children: [new TextRun({ text: 'Contents', bold: true, size: 34, color: GREEN })] }));
C.push(new TableOfContents('Contents', { hyperlink: true, headingStyleRange: '1-2' }));
C.push(P('If the page numbers are missing, right-click the contents and choose **Update field** (Word) or **Update index** (LibreOffice).', { run: { italics: true, size: 18 } }));

// ---- 1 Proposal
C.push(H1('1. Project proposal'));
C.push(H2('1.1 Title'));
C.push(P('**Crowdfund: a mobile-money crowdfunding website for The Gambia, with owner-confirmed donations.**'));
C.push(H2('1.2 Problem statement'));
C.push(P('In The Gambia, people raise money for medical bills, school fees, funerals, emergencies and community projects mostly by sharing a request and a phone number on WhatsApp or Facebook. Donors send money with a mobile-money wallet (Wave, AfriMoney or QMoney). This works, but it has clear weaknesses:'));
C.push(...bullets([
  'Donors cannot see how much has been raised or whether a request is genuine.',
  'Organisers keep no shared record of who gave what, so thanking donors and staying accountable is hard.',
  'Nothing stops the same request, photo or transaction from being reused, and nothing lets the public report a suspicious appeal.',
  'International crowdfunding platforms are built around bank cards and bank payouts in a limited list of countries, which most Gambian organisers and donors cannot use.',
  'The wallets offer no public way for a third party to check that a payment really happened, so any "verified" total has to be built on something the organiser can confirm.',
]));
C.push(H2('1.3 Aim'));
C.push(P('To build a web application where anyone in The Gambia can start a fund and receive donations straight into their own mobile-money wallet, while every donation is recorded, checked by the fund owner, and only counted once it is confirmed.'));
C.push(H2('1.4 Specific objectives'));
C.push(...numbered([
  'Let users register, log in and save their own payout numbers (Wave, AfriMoney or QMoney), checked against The Gambia\'s 9-digit numbering (PURA, 2026).',
  'Let a registered user start a fund with a title, category, goal, story and photo, which goes live only after an admin approves it.',
  'Keep, as a backup under "Other ways to pay", donating by paying the owner\'s own number and then recording the amount, method, transaction ID, the number paid from, the payment time and an optional screenshot.',
  'Refuse any transaction ID that has already been used anywhere on the site, while allowing the same person to donate many times.',
  'Let the fund owner confirm or reject each donation after checking their wallet; count only confirmed donations; log every status change (who, when, old and new status).',
  'Give admins tools to approve, hide and show funds, review donations and tips, handle reports and suspend users.',
  'Keep the site usable on slow mobile connections (small images, compression, caching).',
  'Offer one main payment button, "Pay with mobile money" (Modem Pay, test mode), on every live fund and in the home page\'s Donate card, with the wallet (Wave, AfriMoney or QMoney) chosen on Modem Pay\'s page and the donation confirmed only by a signed webhook; and keep a payout record per fund (collected online, paid out, balance), with payouts simulated in test mode.',
  'Test every rule above with automated tests on a separate test database, and document the system (API reference, diagrams, test table).',
]));
C.push(H2('1.5 Scope'));
C.push(P('**In scope:** the React website and the Laravel API described in this report: accounts, funds, the one main "Pay with mobile money" button (Modem Pay in test mode), the "Other ways to pay" backup confirmed by the owner, My funds and My donations, reports, the admin area, optional tips to the platform, and a simulated payout record per fund.'));
C.push(P('**Out of scope:** real payouts of money (in test mode they are only recorded, and real payouts would need a Modem Pay business account and identity checks of fund owners); automatic checking of wallet transaction IDs (no public wallet API is available); Modem Pay live mode; a mobile app; SMS or email notifications; deployment on a permanent public server (the project is run locally and shared through a Cloudflare quick tunnel for demonstrations).'));
C.push(H2('1.6 Intended users'));
C.push(...table(['User', 'Who they are', 'What they need'], [
  ['Visitor / donor', 'Anyone with a phone or computer, no account needed', 'Find a fund, see its progress, pay the owner\'s wallet and record the donation'],
  ['Registered user (fund owner and/or donor)', 'Organisers raising money for themselves, family or a community; regular donors', 'Start funds, save payout numbers, confirm donations sent to their own number, follow their own donations'],
  ['Admin', 'The people running the site', 'Approve or hide funds, act on reports, suspend abusive users, see overall numbers'],
], [2200, 3200, 3626], 'Intended users'));

// ---- 2 Feasibility
C.push(H1('2. Feasibility study'));
C.push(H2('2.1 Technical feasibility'));
C.push(P('The system uses mature, free and well-documented tools: React 19 with Vite for the website, Laravel 13 (PHP 8.5) with Laravel Sanctum for the API, and MySQL 8.4 for data. All of them run on an ordinary laptop with Ubuntu. Image processing uses PHP\'s GD extension with WebP support. No special hardware is needed. A Cloudflare quick tunnel gives the locally running site a public https address for demonstrations and for Modem Pay\'s webhook.'));
C.push(P('The main technical constraint is outside the system: Wave, AfriMoney and QMoney do not offer a public API to verify a transaction. The design therefore sends the main payment through Modem Pay (test mode), whose signed webhook confirms it, and, for the backup route of paying the owner\'s own number, records the payment details and lets the person who received the money confirm it. The code keeps a place for an automatic check (`app/Payments/Drivers/Wave.php`) if API access becomes available.'));
C.push(H2('2.2 Economic feasibility'));
C.push(...bullets([
  'All software used is free and open source (Laravel, React, Vite, MySQL, Mermaid for diagrams).',
  'Development and testing run on the student\'s own computer; the Cloudflare quick tunnel is free.',
  'Wallet donations move directly between the donor\'s and the owner\'s wallets, so the platform pays no transaction fees and holds no money.',
  'Running the site publicly would add the cost of a domain name and a small server. Modem Pay charges its own fees for online payments; these must be checked with Modem Pay before live use.',
]));
C.push(H2('2.3 Operational feasibility'));
C.push(P('The donation flow follows what Gambians already do: send money with a wallet app and keep the confirmation message. The site adds a record, a progress bar and a confirmation step. Fund owners must check their wallet and press Confirm or Reject for each donation; the "Donations waiting for you" list shows the transaction ID, amount, sender number, time and screenshot side by side to make this quick. Pages are small and cached so they load on slow mobile data. Admin work is limited to approving new funds and handling reports.'));
C.push(H2('2.4 Schedule feasibility'));
C.push(P('The application was built in short iterations, each committed to Git. The real dates below come from the repository history.'));
C.push(...table(['Date (2026)', 'Work completed (from the Git history)'], [
  ['29 November', 'API and website set up; My funds; donors pay the owner\'s own number; home slideshow; site pages, search and categories; 9-digit Gambian numbers; Gamcel numbers; AfriMoney tied to Africell and QMoney to QCell; new visual style; site and API on one address'],
  ['30 November', 'Speed work (WebP photos, caching, gzip); diagrams; README'],
  ['2 December', 'Donation verification (owner confirms, unique transaction IDs, status log); optional Modem Pay test-mode payment; API reference'],
  ['3 December', 'Test-database setup; test table from a real run; README and diagram updates; this report and the presentation'],
  ['4 December', 'First real Modem Pay test payment (test service), with three fixes it exposed; online payment made the first and default way to give, then simplified to one "Pay with mobile money" button with a closed "Other ways to pay" backup and "payout numbers"; payout records per fund (simulated); browser check at desktop and phone sizes; documents updated'],
], [1800, 7226], 'Development timeline'));
C.push(P('[ADD: your overall project dates, e.g. proposal approval, supervision meetings and submission deadline.]', { run: { bold: true, color: '7A4B00' } }));
C.push(H2('2.5 Legal and ethical feasibility'));
C.push(...bullets([
  '**Money:** wallet donations go straight from the donor to the owner\'s own number; the platform never touches them. Online payments would land in the platform\'s Modem Pay account and be paid out to owners, which makes the platform responsible for that money. That is why it is test mode only, with payouts simulated: real payouts would need a Modem Pay business account and identity checks of fund owners first. Modem Pay is used only in test mode, where no real money moves, and was tested end-to-end once against Modem Pay\'s test service (not live) on 4 December 2026, when Modem Pay\'s signed webhook confirmed a D100 test donation; live use would need an agreement with Modem Pay and a way to pay owners.',
  '**Honesty of totals:** only donations confirmed by the person who received the money (or by Modem Pay\'s signed webhook) count. Every change is logged with who made it and when, so totals can be audited.',
  '**Fraud and abuse:** new funds need admin approval; anyone logged in can report a fund; admins can hide funds and suspend users. A transaction ID can be used only once.',
  '**Personal data:** the site stores names, emails, optional phone numbers, payout numbers and payment screenshots. Passwords are hashed; screenshots are stored privately and shown only to the fund owner, the donor and admins. The site has Terms and Privacy pages. Operating publicly would require following The Gambia\'s data-protection rules.',
  '**Images:** photos of people, especially children and patients, need the consent of the people shown. The demonstration photos must be credited or replaced before public use (see References).',
]));

// ---- 3 SRS
C.push(H1('3. Software requirements specification'));
C.push(H2('3.1 User requirements'));
C.push(...bullets([
  '**Visitor / donor:** browse and search funds by category; open a fund and see the amount raised from confirmed donations; pay with one button, "Pay with mobile money" (Modem Pay, test mode), choosing Wave, AfriMoney or QMoney on Modem Pay\'s page without ever seeing a number; as a backup ("Other ways to pay"), send money to the owner\'s own number and record it; register and log in.',
  '**Registered user:** everything a visitor can do; manage profile and payout numbers; start a fund; see My funds with "Donations waiting for you" and confirm or reject them; see My donations with their status; see each fund\'s money collected online, paid out and the balance; report a fund.',
  '**Admin:** log in to the admin area; see an overview; approve, hide and show funds; confirm or reject any donation or tip; handle reports; suspend and unsuspend users; see online money per fund and record (simulated) payouts to owners.',
]));
C.push(H2('3.2 Functional requirements'));
const FR = [
  ['FR-01', 'Register with name, email, password (min. 8 characters, confirmed) and optional phone; log in and log out with a bearer token.'],
  ['FR-02', 'Check Gambian mobile numbers: 9 digits starting 87 (Africell), 83 (QCell) or 86 (Comium), or 7-digit Gamcel numbers starting 9; refuse old 7-digit numbers with "Use the new 9-digit number, e.g. 87 XXX XXXX".'],
  ['FR-03', 'Save one number per method; AfriMoney needs an Africell number, QMoney a QCell number, Wave any accepted network.'],
  ['FR-04', 'Start a fund (title, category, organiser name, story, goal, optional photo up to 2 MB). The owner must have a usable payout number. New funds are pending until an admin approves them.'],
  ['FR-05', 'List and show live funds with the amount raised and number of donations, counting confirmed donations only.'],
  ['FR-06', 'Backup route ("Other ways to pay"): record a donation sent to the owner\'s own number, with amount, method, transaction ID, sender wallet number, payment time (not in the future, within 30 days) and optional screenshot (JPG/PNG/WebP, max 2 MB).'],
  ['FR-07', 'A transaction ID is unique across all donations and tips, ignoring spaces and letter case; the same donor may give many times with different IDs.'],
  ['FR-08', 'Donations start Pending. The fund owner confirms or rejects pending donations to their own funds, with an optional note. Only Pending donations can change.'],
  ['FR-09', 'Log every status change: donation, user, actor (donor, owner, admin, system), old status, new status, note and time.'],
  ['FR-10', 'My donations lists the logged-in user\'s donations with status; payment screenshots are visible only to the owner, the donor and admins.'],
  ['FR-11', 'Logged-in users can report a live fund once (scam, fake story, inappropriate, other).'],
  ['FR-12', 'Admins approve, hide and show funds; confirm or reject donations and tips; resolve reports by hiding the fund or dismissing; suspend and unsuspend users (not themselves or other admins); see overview counts.'],
  ['FR-13', 'One main payment button, "Pay with mobile money" (Modem Pay in test mode), on every live fund (including funds whose owner has no payout number), in the donate sheet and in the home page\'s Donate card, with no separate Wave, AfriMoney or QMoney choices on the site: the donor chooses the wallet on Modem Pay\'s page and never sees a number. Paying the owner\'s own number stays only as a backup under a closed "Other ways to pay" link. The donation is created Pending and confirmed only by a correctly signed `charge.succeeded` webhook for the same amount and currency; repeated webhooks have no further effect.'],
  ['FR-14', 'Keep a payout record per fund: money collected online, paid out to the owner and the balance. The admin records payouts, which can\'t exceed the balance and are simulated in test mode (no money moves); owners see the figures on My funds.'],
];
C.push(...table(['ID', 'Requirement'], FR, [1100, 7926], 'Functional requirements'));
C.push(H2('3.3 Non-functional requirements'));
const NFR = [
  ['NFR-01 Security', 'Passwords hashed (bcrypt); bearer tokens (Sanctum); role checks on every member and admin route; suspended users blocked; rate limits on login, registration, donations, reviews and the webhook; private storage for screenshots; webhook signature checked with a constant-time comparison.'],
  ['NFR-02 Integrity', 'Unique database index on `donations.transaction_id`; status changes done with a conditional update inside a database transaction so two reviewers can never both act.'],
  ['NFR-03 Performance on slow links', 'Fund photos resized to WebP (1200 px ≤ 97 KB, 600 px card ≤ 60 KB); screenshots to 1080 px WebP ≤ 150 KB; JSON and HTML gzipped; built files cached for a year with hashed names.'],
  ['NFR-04 Usability', 'Mobile-first layout; one main payment button; clear error messages next to fields; copy buttons for numbers and transaction IDs in the backup route.'],
  ['NFR-05 Maintainability', 'Payment methods configured in `config/payments.php` behind a `PaymentMethod` interface; documented API; diagrams generated from source; automated tests.'],
  ['NFR-06 Testability', 'Tests run on a separate MySQL database `crowdfund_test`; the test setup refuses any database whose name does not end in `_test`; outside services are faked.'],
  ['NFR-07 Portability', 'Runs on any machine with PHP 8.3+, MySQL 8 and Node.js; site and API served from one address.'],
  ['NFR-08 Reliability', 'The site keeps working, and keeps its data correct, when something goes wrong. If Modem Pay refuses or cannot be reached, the donor gets a clear message and no half-made donation is left. A webhook delivered twice, late, out of order or before its secret is set never counts a payment twice or changes a settled donation (with no secret it answers 503 so Modem Pay retries). A status change and its log line are saved together in one database transaction. Unique indexes and row locks stop duplicate transaction IDs and double payouts even when requests arrive at the same moment.'],
];
C.push(...table(['Requirement', 'Description'], NFR, [2200, 6826], 'Non-functional requirements'));
C.push(H2('3.4 Testable acceptance criteria'));
C.push(P('Each requirement has an acceptance criterion that an automated test checks. Test IDs refer to the test table in Chapter 7 and `docs/TESTING.md`.'));
C.push(...table(['Req.', 'Acceptance criterion', 'Test IDs'], [
  ['FR-01', 'Valid registration returns 201 and a token; invalid fields, a duplicate email or a self-assigned admin flag are refused; correct login returns a working token; wrong password gives "Wrong email or password."; logout deletes the token.', 'AUTH-01 to AUTH-08'],
  ['FR-02', '871234567, +220 83 123 4567, 00220-861-234-567 and 9123456 are accepted and stored in one format; 7123456 is refused with the exact 9-digit message.', 'PHONE-01 to PHONE-03'],
  ['FR-03', 'Saving an 83 number for AfriMoney or an 87 number for QMoney is refused with a message naming the right network.', 'PHONE-04, PHONE-05'],
  ['FR-04', 'A user with a saved number creates a fund that is "pending" and not public; a guest gets 401; a user without a number is refused; invalid fields are refused; only owner and admins can open a pending fund.', 'FUND-01 to FUND-05'],
  ['FR-05', 'With one confirmed, one rejected and one pending donation, the fund and site totals count only the confirmed one.', 'OWN-03, FUND-06'],
  ['FR-06', 'A valid donation is stored Pending with every field; each missing field is refused; a future time, a time over 30 days ago, a wrong-network sender number and an oversized or non-image screenshot are refused.', 'DON-01 to DON-05'],
  ['FR-07', 'Reusing an ID on any fund or method, or with other spacing or case, gives "This transaction ID has already been used."; the database also refuses a duplicate; three donations by one user with different IDs are all accepted.', 'DUP-01, DUP-02, REP-01'],
  ['FR-08', 'The owner confirms and rejects; a second change gives 409; donors, other owners, admins (on the owner route), guests and suspended owners cannot confirm.', 'OWN-01, OWN-02, PERM-01 to PERM-03'],
  ['FR-09', 'After submit and reject there are two log rows with the right user, actor, old and new status, note and time.', 'OWN-04'],
  ['FR-10', 'My donations shows only the user\'s own donations; the screenshot opens for owner, donor and admin and gives 404 to others.', 'REP-01, DON-06'],
  ['FR-11', 'A second report on the same fund by the same user is refused.', 'ADM-05'],
  ['FR-12', 'Admin login works only for admins; approve/hide/show change the fund status and public list; suspend deletes tokens and blocks the user; admins cannot suspend themselves or another admin; normal users get 403 on admin routes.', 'ADM-01 to ADM-06, PERM-04 to PERM-07, AUTH-07'],
  ['FR-14', 'The admin sees, per fund, money collected online (confirmed Modem Pay donations only), paid out and the balance, and records payouts (amount, optional note) that cannot exceed the balance; payouts are simulated in test mode; the owner sees the same figures on My funds.', 'PAY-01 to PAY-06, UI-25, UI-27, UI-54, UI-56'],
  ['FR-13', 'A bad signature gives 400 and changes nothing; a duplicate webhook is handled once; a failed payment stays pending; a wrong amount, live-mode event or guessed reference never confirms; without a test key the option is off; a fund without payout numbers still takes donations. In a real browser: one "Pay with mobile money" button redirects to Modem Pay, "Other ways to pay" is closed by default and still reaches the owner\'s number, and no page shows separate wallet choices.', 'MP-01 to MP-17, UI-01 to UI-24, UI-30 to UI-53'],
  ['NFR-03', 'A large photo becomes WebP at the set width within the size budget; large responses are gzipped when the browser accepts it.', 'SPD-01 to SPD-06'],
  ['NFR-08', 'Modem Pay refusing, failing with a reason, or timing out leaves no donation and a clear 502 message; a webhook before the secret is set gives 503; the same webhook three times is handled once; a late success cannot revive an expired donation; a wrong amount, live-mode event or guessed reference never confirms; the database refuses a duplicate transaction ID; a second status change gives 409; a status change and its log row are saved together; a payout above the balance is refused.', 'MP-05 to MP-07, MP-10, MP-12 to MP-14, DUP-02, OWN-01, OWN-04, PAY-03'],
], [900, 6026, 2100], 'Acceptance criteria and the tests that check them'));
C.push(H2('3.5 Data requirements'));
C.push(...table(['Data', 'Rules'], [
  ['Users', 'Name (max 255), unique email, hashed password, optional phone stored as "+220 XXX XXXX", admin flag, suspension time.'],
  ['Payout numbers', 'At most one per method (Wave, AfriMoney, QMoney) per user, stored in one format and on the right network.'],
  ['Funds', 'Title, category (one of 8), organiser name, story (max 5000), goal in Dalasi (decimal 12,2), optional WebP photo, approval and hidden times.'],
  ['Donations', 'Amount in Dalasi (decimal 12,2), method, owner\'s number, sender number, payment time (UTC), transaction ID (max 100, no spaces, upper case, unique), optional private screenshot, status (pending, confirmed, rejected), reviewer and review time.'],
  ['Status history', 'One row per change: who, actor (donor, owner, admin, system), old status, new status, note, time. Never edited.'],
  ['Tips, reports, webhook events', 'Tip amount, method and unique transaction ID; report reason and note; Modem Pay event key (unique) and outcome.'],
  ['Payouts', 'Fund, amount (decimal 12,2), optional note (max 255), simulated flag (always true in test mode), the admin who recorded it, time.'],
  ['Retention', 'Funds are hidden, not deleted, so their donations and history are kept. If a user row is ever deleted, their donations and history stay (the database sets the link to empty).'],
], [2200, 6826], 'Data requirements'));
C.push(H2('3.6 System requirements'));
C.push(...bullets([
  '**Server:** PHP 8.3 or newer (8.5 used) with pdo_mysql, gd with WebP, exif, mbstring, openssl, fileinfo, zlib, curl, xml, bcmath and intl; Composer 2; MySQL 8 (8.4 used).',
  '**Building the website:** Node.js 22 or newer (26 used) and npm.',
  '**Users:** any recent web browser on a phone or computer; works on slow mobile data.',
  '**Optional:** cloudflared for a public https address; Modem Pay test keys for online payment.',
  '**Testing:** a second MySQL database, `crowdfund_test`, that the app\'s MySQL user may use.',
]));

// ---- 4 Design (portrait part)
C.push(H1('4. System design'));
C.push(P('All diagrams are in `docs/diagrams/` as PNG images with their sources (Mermaid `.mmd` files and HTML wireframes), so they can be redrawn with `npm run render`.'));
C.push(H2('4.1 Use case diagram'));
C.push(...figure('use-case.png', 'Use case diagram', 560, 720));
C.push(P('Figure 1 shows the three actors inside the system\'s reach and the two outside systems. A visitor can browse, view funds, pay with one "Pay with mobile money" button (Modem Pay, choosing Wave, AfriMoney or QMoney there), or, as a backup, send money to the owner\'s payout number and record it (optionally attaching a screenshot, an «extend» use case), and register. A registered user can do everything a visitor can plus manage their payout numbers, start funds, confirm or reject donations to their own funds, see My donations and report funds. Admins approve funds, review donations and tips, handle reports, suspend users, record payouts and see statistics. The wallets are outside the system: in the backup route the donor pays the owner\'s number and the owner checks the wallet. Modem Pay provides the checkout page and confirms payments through its webhook; this was tested end-to-end once against Modem Pay\'s test service (not live) on 4 December 2026, when Modem Pay\'s signed webhook confirmed a D100 test donation.'));
C.push(H2('4.2 User stories and acceptance criteria'));
const stories = [
  ['US-01', 'As a **donor**, I want to see how much a fund has really raised, so that I can trust it.', 'The total counts only confirmed donations; pending and rejected ones are not added (OWN-03).'],
  ['US-02', 'As a **donor**, if I can\'t pay through Modem Pay, I want to send money to the organiser myself and record it, so that they can find my payment.', 'Under "Other ways to pay" the donate form shows the owner\'s number with a copy button and accepts the transaction ID, my number, the time and an optional screenshot; the donation shows as "Waiting for confirmation" (DON-01, UI-09 to UI-11).'],
  ['US-03', 'As a **donor**, I want to give to the same fund more than once.', 'A second and third donation with new transaction IDs are accepted and listed in My donations (REP-01).'],
  ['US-04', 'As a **fund owner**, I want a list of donations waiting for me, so that I can confirm only the ones I received.', 'My funds shows "Donations waiting for you" with the note "Confirm only after you see this payment in your wallet." and Confirm / Reject buttons; confirmed donations count, rejected ones do not (OWN-01, OWN-02).'],
  ['US-05', 'As a **fund owner**, I want nobody else to confirm donations to my fund.', 'Other users get 403; only admins can act, through the admin area (PERM-01 to PERM-03).'],
  ['US-06', 'As an **organiser**, I want to start a fund with a photo and goal.', 'After saving a payout number I can create a fund; it waits for approval and then appears publicly (FUND-01, ADM-02).'],
  ['US-07', 'As an **admin**, I want to stop scams quickly.', 'I can see open reports, hide the fund, and suspend the user, whose tokens stop working at once (ADM-03, ADM-05).'],
  ['US-08', 'As **anyone**, I want the same payment never to be counted twice.', 'A reused transaction ID is refused with a clear message, whatever the fund, method, spacing or case (DUP-01, DUP-02).'],
  ['US-09', 'As a **donor**, I want to pick a fund and an amount and just pay with mobile money (test mode), without typing or seeing anyone\'s number.', 'Every live fund and the home Donate card show one "Pay with mobile money" button; tapping Pay sends me to Modem Pay\'s page, where I choose Wave, AfriMoney or QMoney; the donation is confirmed only when Modem Pay\'s signed webhook reports success (MP-01, MP-08 with a simulated Modem Pay; UI-01 to UI-16; also seen working once against Modem Pay\'s test service).'],
  ['US-10', 'As an **admin**, I want to record what has been paid out of each fund\'s online money.', 'The Payouts page shows collected online, paid out and balance per fund; I can record a payout up to the balance, marked simulated (PAY-01 to PAY-05, UI-25, UI-54).'],
  ['US-11', 'As a **fund owner**, I want to see how much online money my fund has and how much I have been paid.', 'My funds shows collected online, paid out and balance; My account lists my payout numbers (PAY-06, UI-27, UI-28, UI-56, UI-57).'],
];
C.push(...table(['ID', 'User story', 'Acceptance criteria'], stories, [800, 3900, 4326], 'User stories'));

// ---- 4 Design (landscape part: class diagram and ERD)
const L = [];
L.push(H2('4.3 Class diagram'));
L.push(...figure('class.png', 'Class diagram of the Laravel back end', 900, 440));
L.push(P('The Eloquent models (`User`, `UserPaymentNumber`, `Campaign`, `Donation`, `DonationStatusChange`, `Tip`, `Report`, `PaymentWebhookEvent`, `Payout`) map to the database tables. `FundPayouts` adds up each fund\'s online money (collected, paid out, balance). `Donation::review()` moves a donation out of Pending and writes the history row in one transaction. Payment methods implement the `PaymentMethod` interface (`ManualTransfer`, and `Wave` which extends it); `PaymentMethods` builds them from `config/payments.php`. `GambianPhone` holds the number rules shared by validation and storage, and `ModemPay` wraps the optional Modem Pay API and webhook signature check.'));
L.push(new Paragraph({ children: [new PageBreak()] }));
L.push(H2('4.4 Entity relationship diagram'));
L.push(...figure('erd.png', 'Entity relationship diagram (application tables)', 900, 450));
L.push(P('The ERD is generated by `crowdfund-api/scripts/erd.php` from MySQL\'s `information_schema` after the migrations have run, so it matches the migrations exactly: every column with its MySQL type, nullability, default, foreign key with its delete rule, and unique index. It was generated from both the test and the development database and the two were identical.'));

// ---- back to portrait: rest of chapter 4
const D = [];
D.push(H3('Main tables'));
D.push(...table(['Table', 'Purpose', 'Important keys and rules'], [
  ['users', 'Accounts; `is_admin` and `suspended_at` control access', '`email` unique'],
  ['user_payment_numbers', 'The owner\'s payout numbers: one per method per user', 'unique (`user_id`, `method`); deleted with the user'],
  ['campaigns', 'Funds; `approved_at` and `hidden_at` give the status', '`user_id` set to null if the owner is deleted'],
  ['donations', 'Every donation with its payment details and status', '`transaction_id` unique; `online_reference` unique; `campaign_id` cascade; `user_id`, `reviewed_by` set null'],
  ['donation_status_changes', 'History of every status change', '`donation_id` cascade; `user_id` set null'],
  ['tips', 'Optional tips to the platform\'s numbers', 'unique (`method`, `transaction_id`)'],
  ['reports', 'Reports about funds', '`fund_id` and `user_id` cascade'],
  ['payment_webhook_events', 'Modem Pay webhook events already handled', 'unique (`provider`, `event_key`): makes the webhook idempotent'],
  ['payouts', 'Online money paid out to a fund\'s owner (simulated in test mode)', '`campaign_id` cascade; `recorded_by` set null'],
  ['personal_access_tokens', 'Sanctum login tokens', '`token` unique; linked to users without a foreign key (polymorphic)'],
], [2300, 3600, 3126], 'Application tables'));
D.push(P('Laravel\'s own support tables (sessions, cache, jobs and others) are shown separately in Figure 4.'));
D.push(...figure('erd-framework.png', 'Laravel support tables (no foreign keys)', 600, 200));
D.push(H2('4.5 Further diagrams'));
D.push(...figure('architecture.png', 'System architecture', 520, 660));
D.push(P('Figure 5 shows how the parts connect; it is explained in Chapter 5.'));
D.push(...figure('navigation.png', 'Navigation flow of the website (hash routes)', 600, 460));
D.push(P('Figure 6 shows the pages and how users move between them. Pages that need a login send the user to `#/login?next=…`, which returns them to where they were. Starting a fund without a saved payout number sends the user to My account first.'));
D.push(...figure('donation-sequence.png', 'Sequence of a wallet donation, from payment to owner confirmation', 600, 360));
D.push(P('Figure 7 shows the main flow. The donor pays in their wallet app, outside the system, then records the payment; the API checks the transaction ID is unused and stores the donation as Pending with its first history line. The owner later sees it in "Donations waiting for you", checks the wallet and confirms; the API changes the status only if it is still Pending and logs who did it.'));
D.push(...figure('online-payment-sequence.png', 'Sequence of an optional online donation with Modem Pay (test mode)', 600, 360));
D.push(P('Figure 8 shows the Modem Pay flow. The automated tests cover it with simulated Modem Pay responses, and it was tested end-to-end once against Modem Pay\'s test service (not live) on 4 December 2026, when Modem Pay\'s signed webhook confirmed a D100 test donation. The API creates the donation and a payment intent, and the donor pays on Modem Pay\'s page. Returning to the site changes nothing; only the webhook does, after its signature is checked and the event is stored once.'));
D.push(...figure('donation-states.png', 'Donation status', 520, 340));
D.push(...figure('fund-states.png', 'Fund status', 380, 280));
D.push(P('Figures 9 and 10 show the statuses. A donation leaves Pending once, to Confirmed or Rejected. A fund is Pending until approved, Active while raising, Completed when confirmed donations reach the goal, and Hidden when an admin hides it.'));
D.push(H2('4.6 User interface wireframes'));
D.push(P('Low-fidelity wireframes were drawn for the main screens before styling. They are grey boxes on purpose: they fix the layout and content, not the colours.'));
const wfs = [
  ['wireframe-home.png', 'Home page', 'Slideshow with a short introduction, a quick "Donate now" card, site statistics and the current funds.'],
  ['wireframe-browse.png', 'Browse funds', 'Search box and category filter above a grid of fund cards with progress bars.'],
  ['wireframe-fund.png', 'Fund page', 'Photo, story and organiser on the left; amount raised, the "Pay with mobile money" button with a closed "Other ways to pay" link, and recent confirmed donations on the right.'],
  ['wireframe-donate-pay.png', 'Backup ("Other ways to pay"), step 2', 'The owner\'s number with a copy button, the transaction ID, the number paid from, the payment time and an optional screenshot.'],
  ['wireframe-start-fund.png', 'Start a fund', 'Title, category, goal, story and photo; a note that the fund waits for approval.'],
  ['wireframe-my-funds.png', 'My funds', '"Donations waiting for you" with the warning note and Confirm / Reject for each donation, above the list of the owner\'s funds.'],
  ['wireframe-my-donations.png', 'My donations', 'Each donation with its fund, amount, status and the payment facts.'],
  ['wireframe-admin-donations.png', 'Admin: donations', 'Filter by status and method; each donation with its history and Confirm / Reject.'],
];
for (const [f, title, text] of wfs) {
  D.push(...figure(f, `Wireframe: ${title}`, 560, 420));
  D.push(P(text));
}

// ---- 5 Tech stack and architecture
D.push(H1('5. Technology stack and architecture'));
D.push(H2('5.1 Technology stack'));
D.push(...table(['Layer', 'Technology (version used)', 'Why'], [
  ['Website', 'React 19, Vite 8, plain CSS, hash routes', 'Fast single-page site; small build; works when served as static files'],
  ['API', 'Laravel 13 on PHP 8.5, Laravel Sanctum 4', 'Routing, validation, Eloquent ORM, migrations, rate limiting and token login out of the box'],
  ['Database', 'MySQL 8.4', 'Reliable relational database with unique indexes and transactions'],
  ['Images', 'PHP GD with WebP', 'Resize and compress photos and screenshots on the server'],
  ['Testing', 'PHPUnit 12 (`php artisan test`), oxlint for the website', 'Automated API tests on a separate database; lint checks for the React code'],
  ['Sharing', 'Cloudflare quick tunnel (cloudflared)', 'A temporary https address for demonstrations and the Modem Pay webhook'],
  ['Online payment (optional)', 'Modem Pay API, test mode (tested end-to-end once against its test service)', 'Hosted checkout and signed webhooks for Gambian payments'],
  ['Documentation', 'Mermaid 11, headless Chromium', 'Diagrams kept as text and rendered to PNG'],
], [1800, 3400, 3826], 'Technology stack'));
D.push(H2('5.2 How React, the Laravel API and MySQL work together'));
D.push(...figure('architecture.png', 'System architecture (repeated for reference)', 480, 600));
D.push(...numbered([
  '**One address.** `npm run build` compiles the React site into `crowdfund-api/public/app`. `php artisan serve` (with the custom `server.php` router) serves those files at `/` and the API at `/api`, so one tunnel or domain covers both. During development, Vite\'s dev server on port 5173 forwards `/api` to Laravel on port 8000.',
  '**React → API.** The site calls the API with `fetch` and JSON (`crowdfund-ui/src/api.js`). After login, the Sanctum bearer token is kept in the browser\'s localStorage and sent as `Authorization: Bearer <token>`. Uploads (fund photo, screenshot) are sent as multipart form data.',
  '**API pipeline.** Each request passes through middleware: `auth:sanctum` for logged-in routes, `EnsureNotSuspended`, `EnsureAdmin` for the admin area, rate limits, and `CompressResponse` which gzips large responses. Controllers validate the input and call the models.',
  '**API → MySQL.** Eloquent models read and write MySQL through PDO. Rules that must never be broken are also enforced by the database: the unique transaction ID index and foreign keys. Status changes run in a database transaction.',
  '**Files.** Fund photos are stored on the public disk as WebP and served as static files with long cache times; payment screenshots go to the private disk and are streamed only to allowed users.',
  '**Outside the system.** Wallet payments happen in the wallet apps. Modem Pay (optional, test mode) is called with the secret key to create a payment, and calls back the webhook through the tunnel. This was tested end-to-end once against Modem Pay\'s test service (not live) on 4 December 2026, when Modem Pay\'s signed webhook confirmed a D100 test donation; the automated tests use simulated responses.',
]));
D.push(H3('Example: recording a donation'));
D.push(...code([
  'POST /api/campaigns/1/donations            (Authorization: Bearer <token> is optional)',
  '{ "amount": 500, "payment_method": "wave", "transaction_id": "T 2412 05AB",',
  '  "sender_number": "831 111 222", "paid_at": "2026-12-02T20:17:06+00:00" }',
  '',
  '201 Created',
  '{ "id": 1, "amount": 500, "payment_method": "wave", "transaction_id": "T241205AB",',
  '  "sender_number": "+220 831 111 222", "recipient_number": "+220 871 234 567",',
  '  "status": "pending", ... }',
]));
D.push(P('This exchange is taken from `docs/API.md`, where every one of the 44 endpoints is listed with real example requests and responses recorded on the test database.'));

// ---- 6 Implementation
D.push(H1('6. Implementation'));
D.push(P('The code is in two folders: `crowdfund-api` (Laravel) and `crowdfund-ui` (React). The main parts are described below with the files where they live. Screenshots are to be added by the student from the running site.'));
D.push(H2('6.1 Accounts and Gambian phone numbers'));
D.push(P('`AuthController` handles registration, login and logout with Sanctum tokens; passwords are hashed by Laravel. `App\\Support\\GambianPhone` normalises numbers to "+220 XXX XXXX" format, recognises the network from the prefix (87 Africell, 83 QCell, 86 Comium, 9 Gamcel) and explains why a number is refused. The same rules exist in the browser (`gambianMobile()` in `crowdfund-ui/src/lib.js`) so errors appear before sending. `AccountController` saves one number per method and checks the network each method needs.'));
D.push(shot('register form showing "Use the new 9-digit number, e.g. 87 XXX XXXX"'));
D.push(shot('My account page with "My payout numbers" (Wave, AfriMoney and QMoney fields)'));
D.push(H2('6.2 Starting and approving a fund'));
D.push(P('`CampaignController::store` checks that the owner has a usable payout number, validates the form and stores the photo through `App\\Support\\FundImage`, which converts it to a 1200 px WebP and a 600 px card image within fixed size budgets. New funds have no `approved_at` and stay private until an admin approves them in the admin area (`Admin\\FundController`).'));
D.push(shot('Start a fund form'));
D.push(shot('fund page with photo, progress bar and the "Pay with mobile money" button'));
D.push(H2('6.3 Donating and owner confirmation'));
D.push(P('`DonationController::store` validates the donation. The transaction ID is normalised (spaces removed, upper case) and checked against all donations and tips; the database\'s unique index stops two identical submissions arriving at the same moment. The donation and its first history line are saved in one transaction. An optional screenshot is shrunk in the browser and re-encoded on the server by `PaymentScreenshot` to a private WebP.'));
D.push(P('Owners see pending donations to their funds in "Donations waiting for you" (`IncomingDonationController`, `WaitingDonations.jsx`) with the note "Confirm only after you see this payment in your wallet." Confirm and Reject call `Donation::review()`:'));
D.push(...code([
  'public function review(DonationStatus $to, ?User $by, string $actor, ?string $note = null): bool',
  '{',
  '    $moved = DB::transaction(function () use ($to, $by, $actor, $note) {',
  '        $updated = static::whereKey($this->id)',
  '            ->where(\'status\', DonationStatus::Pending)          // only a pending donation moves',
  '            ->update([\'status\' => $to, \'reviewed_at\' => now(), \'reviewed_by\' => $by?->id]);',
  '        if ($updated === 0) return false;                      // someone else acted first: 409',
  '        $this->statusChanges()->create([... who, actor, from, to, note ...]);',
  '        return true;',
  '    });',
  '    ...',
  '}',
]));
D.push(P('Because the update only matches a Pending row, two people (or a person and Modem Pay) can never both change the same donation. Only confirmed donations are summed for totals (`Campaign::scopeWithTotals`).'));
D.push(shot('Donate sheet, step 1: amount and the "Pay D… with mobile money" button'));
D.push(shot('backup "Other ways to pay", step 2: owner\'s number, transaction ID, number paid from, payment time, screenshot'));
D.push(shot('error "This transaction ID has already been used."'));
D.push(shot('My funds: Donations waiting for you with Confirm and Reject'));
D.push(shot('a donation\'s History showing who changed the status and when'));
D.push(shot('My donations with pending and confirmed donations'));
D.push(H2('6.4 Admin area'));
D.push(P('The admin area (`#/admin`, controllers in `app/Http/Controllers/Admin`) has an overview, users (with suspend, which also deletes the user\'s tokens), funds (approve, hide, show), donations, tips and reports. Every admin route checks `EnsureAdmin`; admins cannot suspend themselves or other admins.'));
D.push(shot('admin overview'));
D.push(shot('admin Funds page approving a pending fund'));
D.push(shot('admin Users page suspending a user'));
D.push(shot('admin Reports page'));
D.push(H2('6.5 Online payment with Modem Pay (test mode)'));
D.push(P('**One main button.** "Pay with mobile money" is the one main payment choice in the donate sheet, on every live fund page (also when the owner has saved no payout number) and in the home page\'s Donate card; the site shows no separate Wave, AfriMoney or QMoney choices. The donor picks a fund and an amount and taps Pay; the site creates the payment and sends them straight to Modem Pay\'s checkout page, where they choose the wallet, so they never type or see the owner\'s number. Paying the owner\'s own number is kept only as a backup under a small "Other ways to pay" link, closed by default, so the owner-confirms flow still works and is still tested.'));
D.push(P('`App\\Payments\\ModemPay` is switched on only when `MODEMPAY_SECRET_KEY` is a test key (`sk_test_…`). `OnlineDonationController` creates a Pending donation with a random secret reference, then a payment intent with `POST https://api.modempay.com/v1/payments`, sending the donation ID and reference as metadata, and returns Modem Pay\'s checkout link. `ModemPayWebhookController` handles `POST /api/webhooks/modempay`:'));
D.push(...bullets([
  'It checks the `x-modem-signature` header: the hex HMAC-SHA512 of the raw request body with the webhook secret, compared in constant time. A wrong or missing signature gives 400 and nothing changes.',
  'It stores each event (event name + Modem Pay payment ID) under a unique key first, so a repeated delivery is answered "duplicate" and does nothing.',
  'It confirms the donation (actor "system") only for `charge.succeeded`, in test mode, when the amount and currency match. A failed charge leaves it Pending; a cancelled or expired payment rejects it.',
]));
D.push(P('Wallet donations keep the owner-confirms flow; owners cannot confirm online payments by hand. Keys stay in `.env`, which is never committed; `.env.example` has empty placeholders.'));
D.push(P('**Testing status:** the automated tests still use simulated Modem Pay responses: they fake Modem Pay\'s API from its documentation and sign the webhooks with a made-up secret. In addition, the integration was tested end-to-end once against Modem Pay\'s **test** service (not live) on 4 December 2026. A D100 test payment was made on Modem Pay\'s test checkout for a test fund; Modem Pay reported it successful, its signed `charge.succeeded` webhook reached the app through the tunnel, and the donation was confirmed by "system" with Modem Pay\'s reference as its transaction ID. Getting there exposed three real problems (an API key without `payments:write`, an uncaught timeout, and a stale webhook secret in a running server), listed with their fixes in Section 7.4. Failed, cancelled and expired payments have only been tested with simulated responses, and nothing has been tried in live mode.'));
D.push(shot('fund page with the "Pay with mobile money" button and the closed "Other ways to pay" link'));
D.push(shot('Donate sheet and home Donate card with the "Pay D… with mobile money" button'));
D.push(shot('Modem Pay test checkout page'));
D.push(shot('My donations or admin Donations showing the online donation confirmed by "system" with its Modem Pay reference'));
D.push(H2('6.6 Payouts (simulated)'));
D.push(P('Online payments land in the platform\'s Modem Pay account, not the owner\'s wallet, so each fund has a payout record. `App\\Support\\FundPayouts` adds up the money **collected online** (confirmed Modem Pay donations only; wallet transfers already went to the owner), the **paid out** total of the fund\'s payouts, and the **balance**. The admin\'s Payouts page (`Admin\\PayoutController`, `PayoutsPage.jsx`) lists every fund with online money and records a payout with an amount and an optional note. The fund row is locked while the balance is checked, so a payout can never exceed it, even if two admins act at once. Owners see the same three figures on My funds.'));
D.push(P('**Simulated in test mode:** recording a payout keeps a record (marked simulated) but moves no money. Real payouts would need a Modem Pay business account, with payouts or sub-accounts, and identity checks of fund owners before money is sent to them.'));
D.push(shot('admin Payouts page: collected online, paid out, balance, and a recorded simulated payout'));
D.push(shot('My funds showing a fund\'s online money: collected, paid out, balance'));
D.push(H2('6.7 Speed on slow connections'));
D.push(P('Fund photos and slideshow images are WebP; the slideshow loads only the photos it needs; pages other than the home page are loaded on demand. `server.php` sends long cache headers for hashed build files and fund photos, ETags, and pre-compressed `.gz` files; `CompressResponse` gzips API responses over a size threshold.'));
D.push(shot('home page on a phone'));
D.push(shot('browse page with search and category filter'));

D.push(H2('6.8 How the website meets the frontend requirements'));
D.push(...table(['Requirement', 'Where it is in the React code'], [
  ['Reusable components, props and state', '`components/` holds 20 reusable components, e.g. `FundCard`, `ProgressBar`, `MethodCard`, `PhoneField`, `Sheet`, `DonationDetails`; pages keep their data in React state (`useState`, `useEffect`).'],
  ['Forms and input handling', 'Register and log in, My account (profile and payout numbers), Start a fund (with photo), the Donate sheet (one main button, with the "Other ways to pay" backup and screenshot upload), Report a fund, admin actions.'],
  ['Data from the Laravel API', 'All data comes from the API through `src/api.js` (`fetch`, JSON, bearer token); nothing is hard-coded.'],
  ['Displaying records', 'Fund list and fund pages, My funds, Donations waiting for you, My donations with history, the admin lists of users, funds, donations, tips and reports.'],
  ['Creating, updating and deleting records', 'Create: accounts, funds, donations, reports, payouts (admin). Update: profile, payout numbers, donation status (confirm or reject), fund status (approve, hide, show), user suspension. Delete: a saved payout number is removed by clearing it. Funds are hidden rather than deleted so that donation history is kept.'],
  ['Navigation, validation feedback, errors', 'Navbar and footer, hash routes with return to the previous page after login, field-level messages (e.g. the 9-digit phone message), API errors shown in alerts.'],
  ['Search and filtering', 'Browse funds: word search and category filter; owner and admin lists filtered by status.'],
], [2600, 6426], 'Frontend requirements and where they are met'));

// ---- 7 Testing
D.push(H1('7. Testing'));
D.push(H2('7.1 Test plan'));
D.push(...table(['Item', 'Plan'], [
  ['Objective', 'Show that the system meets every functional requirement (FR-01 to FR-14) and non-functional requirement (NFR-01 to NFR-08) through the acceptance criteria in Section 3.4, covering the use cases and user stories.'],
  ['In scope', 'Registration and login, phone-number rules, funds, donations and the backup route, duplicate transaction IDs, owner confirmation and the status log, admin actions, roles and permissions, the Modem Pay integration and its webhook, payouts, image compression, and the payment and payout screens in a browser.'],
  ['Out of scope', 'The wallet apps themselves; Modem Pay\'s own service beyond one manual end-to-end test; Modem Pay live mode; load and penetration testing; automated tests of the React pages other than the payment and payout screens (checked by hand).'],
  ['Test levels and types', 'Unit tests (phone rules, image conversion); feature tests that send real HTTP requests to the API and check responses, validation messages, status codes, authorisation and database state; a browser check in headless Chromium at desktop and phone sizes; one manual end-to-end payment against Modem Pay\'s test service; lint and build of the website.'],
  ['Traceability', 'Each test has an ID by area (AUTH, PHONE, FUND, DON, DUP, REP, OWN, ADM, PERM, MP, PAY, SPD, SITE, and UI for the browser check). Section 3.4 maps every requirement to the IDs that check it.'],
  ['Environment', 'PHP 8.5, Laravel 13, PHPUnit 12, MySQL 8.4, Node.js 26, headless Chromium, on Ubuntu. Tests use only the database `crowdfund_test`; the browser check runs a separate copy of the app on that database.'],
  ['Test data', 'Made-up users and funds created by each test and rolled back afterwards; the browser check wipes and seeds `crowdfund_test` with made-up people (`scripts/browser-seed.php`). No real user data is used. Modem Pay keys in tests are made up and its responses are simulated.'],
  ['When tests run', 'The full automated suite runs after every code change, before it is committed; the browser check runs after changes to the payment or payout screens. The test table is regenerated from the latest run.'],
  ['Entry criteria', '`crowdfund_test` exists and the app\'s MySQL user can use it (`scripts/setup-test-db.sh` prints OK); `composer install` and `npm install` have been run.'],
  ['Pass (exit) criteria', 'Every automated test case passes; every browser check passes; each requirement has at least one passing test; every failure met is recorded with its cause, fix and retest (Section 7.5).'],
  ['Risks', 'Unstable internet can time out the browser check\'s real redirect to Modem Pay (the app fails cleanly; the check is rerun); Modem Pay\'s real service was exercised only once; screens outside the browser check rely on manual checks.'],
  ['Deliverables', '`docs/TESTING.md` (generated from the JUnit log by `scripts/test-table.py`, with the browser results), the failures list, and the screenshots in Section 7.6.'],
], [2000, 7026], 'Test plan'));
D.push(H3('How the tests are run'));
D.push(...bullets([
  '**Automated API tests** (PHPUnit through `php artisan test`): feature tests send real HTTP requests to the API and check responses and database state; unit tests check the phone rules and image conversion.',
  '**Separate database:** tests use the MySQL database `crowdfund_test`, forced in `phpunit.xml`. `tests/TestCase.php` stops the run if the database name does not end in `_test`, so the real data can never be touched.',
  '**No outside calls:** Modem Pay\'s responses are simulated (its API is faked from its documentation), real HTTP requests are blocked, and the keys used in tests are made up. The automated Modem Pay tests (MP-01 to MP-17) therefore check this application\'s handling of Modem Pay; the one end-to-end test against Modem Pay\'s test service is described in Section 6.5.',
  '**Browser check:** a real browser (headless Chromium, `crowdfund-ui/scripts/browser-check.mjs`) drives the site at desktop (1280×900) and phone (390×844, touch) sizes against a copy of the app on the test database: the one "Pay with mobile money" button and its redirect to Modem Pay\'s test checkout, the closed "Other ways to pay" backup, a sweep of eight pages for separate wallet choices, "My payout numbers", recording a payout and the owner\'s figures, with no sideways scrolling (Section 7.4).',
  '**Website checks:** `npm run lint` and `npm run build`; other pages were checked by hand during development.',
]));
D.push(H2('7.2 Results'));
D.push(P(`Run: ${runWhen}. Environment: ${runEnv}. **Result: ${runResult}.** The table is produced from the run\'s JUnit log by \`crowdfund-api/scripts/test-table.py\`, so the Actual Result and Status columns come from the run itself.`));
D.push(...table(['Area', 'Test cases', 'Passed', 'Failed'], areaRows, [4226, 1600, 1600, 1600], 'Test results by area'));
D.push(shot('terminal showing php artisan test with every test passing'));

// ---- landscape: full test table
const T = [];
T.push(H2('7.3 Test table'));
T.push(P('Tests that run several cases (data sets) are one row; the Actual Result says how many cases passed. The test method behind each ID is listed in `docs/TESTING.md`. In the MP rows, "Modem Pay" means the simulated Modem Pay used by the automated tests.'));
T.push(...table(['Test Case', 'Functionality', 'Expected Result', 'Actual Result', 'Status'],
  testRows, [1300, 3300, 5400, 2900, 1058], 'Test table (real run)', { size: 17 }));
T.push(H2('7.4 Browser check (desktop and phone)'));
const uiBlock = testingMd.split('## Browser check (desktop and phone)')[1]?.split('## Problems found')[0] ?? '';
const uiResult = (uiBlock.match(/\*\*Result: (.+?)\*\*/) || [])[1] || '';
const uiRows = [...uiBlock.matchAll(/^\| \*\*(UI-\d+)\*\* \| (\w+) \| (.+?) \| (.+?) \| (Pass|\*\*Fail\*\*) \|$/gm)].map((m) => [m[1], m[2], m[3], m[4], m[5].replace(/\*\*/g, '')]);
if (uiRows.length < 10) throw new Error('Browser check rows missing from TESTING.md');
T.push(P(`A real browser (headless Chromium) drove the site at desktop and phone sizes against a copy of the app on the test database; the online steps made real Modem Pay test-mode payment intents and checked the redirect to Modem Pay\'s checkout. Result: ${uiResult}.`));
T.push(...table(['Test Case', 'Size', 'Functionality (expected)', 'Actual Result', 'Status'], uiRows, [1100, 1100, 6700, 3900, 1058], 'Browser check (real run)', { size: 17 }));
T.push(H2('7.5 Failures found, fixes and retests'));
T.push(P('These are the real failures met while building and testing, in the order they happened.'));
T.push(...table(['#', 'Found by', 'Problem (actual result)', 'Cause', 'Fix', 'Retest'],
  defectRows, [500, 2000, 3100, 3000, 3600, 1758], 'Failures, fixes and retests', { size: 17 }));

// ---- portrait: rest
const R = [];
R.push(H2('7.6 Screenshots of tests in the running site'));
R.push(shot('donate form refusing a reused transaction ID'));
R.push(shot('owner confirming a donation; the total going up'));
R.push(shot('a normal user opening #/admin and being refused'));

R.push(H1('8. Conclusion'));
R.push(P('The project produced a working crowdfunding website for The Gambia built around how people already pay: one "Pay with mobile money" button takes the donor to Modem Pay, where they choose Wave, AfriMoney or QMoney (test mode), and the donation is confirmed by Modem Pay\'s signed webhook. As a backup, donors can still send money straight to the owner\'s own number; because the wallets offer no public way to verify such a transaction, the owner confirms it, and the system makes that step quick and auditable: unique transaction IDs, a waiting list with all payment details, and a log of every status change.'));
R.push(P('All the objectives in Section 1.4 were met in the code. Funds, accounts, Gambian 9-digit numbers, owner confirmation, My funds and My donations, reports, the admin area, speed improvements, one "Pay with mobile money" button through Modem Pay (test mode, signed and idempotent webhook), with the owner-confirmed route kept as a backup, and a simulated payout record per fund are in place, and the online and payout screens were checked in a real browser at desktop and phone sizes. The automated tests use simulated Modem Pay responses, and the Modem Pay part was also tested end-to-end once against Modem Pay\'s test service (not live) on 4 December 2026, when Modem Pay\'s signed webhook confirmed a D100 test donation. Everything is checked by ' + runResult.split(' ')[0] + ' automated test cases on a separate database, all passing, and documented in an API reference, diagrams and a test table.'));
R.push(H1('9. Limitations and recommendations'));
R.push(H2('9.1 Limitations'));
R.push(...bullets([
  '**Manual verification:** donations are only as reliable as the owner\'s confirmation. A dishonest owner could confirm payments that never arrived to make a fund look more successful.',
  '**No automatic wallet checks:** Wave, AfriMoney and QMoney offer no public verification API, so transaction IDs are checked by hand.',
  '**Modem Pay is test mode only:** it was tested end-to-end once against Modem Pay\'s test service (one successful payment); failed, cancelled and expired payments have only been tested with simulated responses, and live mode has never been tried. No real money moves. Online payments would go to the platform\'s Modem Pay account, not the owner\'s wallet, so live use needs payouts or sub-accounts. Confirmed test donations count toward totals, so testing should use a test fund.',
  '**Hosting:** the site runs on a laptop and is shared through a Cloudflare quick tunnel, whose address changes on every restart.',
  '**No notifications:** owners are not told by SMS or email when a donation is waiting.',
  '**Payouts are simulated:** the payout record shows what is owed to each owner, but no money is transferred. Real payouts would need a Modem Pay business account (payouts or sub-accounts) and identity checks of fund owners.',
  '**Website tests:** only the online payment and payout screens have an automated browser check; the other React pages were checked by hand.',
  '**Photos:** some demonstration photos have no recorded source and must be credited or replaced before public use.',
]));
R.push(H2('9.2 Recommendations and future work'));
R.push(...bullets([
  'Ask Wave, AfriMoney and QMoney for merchant or verification APIs; the `PaymentMethod` drivers (`app/Payments/Drivers/Wave.php`) are where an automatic check would go.',
  'Repeat the end-to-end test against Modem Pay\'s test service after any change, and also try a failed and a cancelled payment there; consider a fixed tunnel or server address so the webhook address and secret stop changing.',
  'Move Modem Pay to live mode with real payouts to fund owners: open a Modem Pay business account (payouts or sub-accounts), agree fees and terms, and add identity checks of fund owners before any money is sent.',
  'Send SMS or WhatsApp alerts to owners when a donation is waiting, and to donors when it is confirmed.',
  'Add donor-visible proof, such as showing when and by whom each donation was confirmed, and let donors dispute a rejection.',
  'Deploy on a permanent server with a domain name, HTTPS and daily database backups.',
  'Add automated browser tests for the main pages (for example with Playwright).',
  'Add identity checks for fund owners (for example ID or phone verification) before large funds go live.',
]));

R.push(H1('10. References'));
const refs = [
  'Laravel (2026) *Laravel 13.x documentation*. Available at: https://laravel.com/docs/13.x (Accessed: 3 December 2026).',
  'Laravel (2026) *Laravel Sanctum*. Available at: https://laravel.com/docs/13.x/sanctum (Accessed: 3 December 2026).',
  'Meta Open Source (2026) *React documentation*. Available at: https://react.dev (Accessed: 3 December 2026).',
  'Vite (2026) *Vite documentation*. Available at: https://vite.dev/guide/ (Accessed: 3 December 2026).',
  'Oracle (2026) *MySQL 8.4 Reference Manual*. Available at: https://dev.mysql.com/doc/refman/8.4/en/ (Accessed: 3 December 2026).',
  'Modem Pay (2026) *Modem Pay developer documentation* (authentication, test mode, payment intents, webhooks). Available at: https://docs.modempay.com (Accessed: 2 December 2026).',
  'Public Utilities Regulatory Authority (PURA) (2026) *Public notice: migration of the national mobile numbering plan from 7-digit to 9-digit format*, 14 July. Available at: https://pura.gm/public-notice-migration-of-the-national-mobile-numbering-plan-from-7-digit-to-9-digit-format/ (Accessed: 3 December 2026).',
  'The Point (2026) \'PURA: Gambia transitions to 9-digit mobile numbers today\', 4 September. Available at: https://thepoint.gm/africa/gambia/headlines/pura-gambia-transitions-to-9-digit-mobile-numbers-today (Accessed: 3 December 2026).',
  'Unsplash (2026) *Unsplash License*. Available at: https://unsplash.com/license (Accessed: 3 December 2026). Demonstration photo by Larm Rmah, available at: https://unsplash.com/photos/AEaTUnvneik.',
  'Mermaid (2026) *Mermaid diagramming documentation*. Available at: https://mermaid.js.org (Accessed: 30 November 2026).',
  'Cloudflare (2026) *Quick Tunnels (TryCloudflare)*. Available at: https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/do-more-with-tunnels/trycloudflare/ (Accessed: 3 December 2026).',
];
for (const r of refs) {
  R.push(new Paragraph({ spacing: { after: 120, line: 280 }, indent: { left: 400, hanging: 400 },
    children: r.split(/(\*[^*]+\*)/).map((t) => t.startsWith('*') && t.endsWith('*') ? new TextRun({ text: t.slice(1, -1), italics: true }) : new TextRun(t)) }));
}
R.push(P('**Note on images:** the other demonstration photos on the home page were supplied by the student from the `demo-images/` folder without a recorded source. [ADD: their sources and licences, or replace them with photos from Unsplash or Pexels and cite them here.]', { run: {} }));

R.push(H1('Appendix A. Screenshots to take'));
R.push(P('Take each screenshot from the running site (with test data, never real users\' details) and paste it where the placeholder appears in this report:'));
// filled after all placeholders are known (see below)
const appendixIndex = R.length;

R.push(H1('Appendix B. Project documents'));
R.push(...table(['Document', 'Contents'], [
  ['README.md', 'Installation, database, .env settings (no secrets), running the API and site, tests, creating the admin account, Modem Pay set-up'],
  ['docs/API.md', 'All 44 endpoints: method, URL, purpose, who may use them, parameters, real example requests and responses'],
  ['docs/TESTING.md', 'Test table from a real run, failures met and how they were fixed'],
  ['docs/diagrams/', 'All diagrams and wireframes as PNG with their sources'],
  ['docs/Crowdfund_Presentation.pptx', 'Presentation slides'],
  ['docs/build/', 'Scripts that build this report and the slides from the repository'],
], [3000, 6026], 'Project documents'));

R.push(H1('Appendix C. API endpoints'));
R.push(P('A summary of every endpoint. `docs/API.md` gives the parameters and real example requests and responses for each one.'));
const apiMd = fs.readFileSync(path.join(ROOT, 'docs/API.md'), 'utf8');
const apiRows = [...apiMd.matchAll(/^\| `([A-Z]+)` \| \[`([^`]+)`\]\([^)]*\) \| (.+?) \| (.+?) \|$/gm)].map((m) => [m[1], m[2], m[3], m[4]]);
if (apiRows.length < 40) throw new Error(`Only ${apiRows.length} endpoints parsed from API.md`);
R.push(...table(['Method', 'URL', 'Purpose', 'Who'], apiRows, [900, 3300, 3000, 1826], 'API endpoints', { size: 16 }));

R.splice(appendixIndex, 0, ...numbered(screenshots, 'shots'));

// ---------------------------------------------------------------------------------------------
const footer = new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ children: ['Crowdfund project report · page ', PageNumber.CURRENT], size: 16, color: '808080' })] })] });
const portrait = { page: { size: { width: 11906, height: 16838 }, margin: { top: 1440, bottom: 1440, left: 1440, right: 1440 } } };
const landscape = { page: { size: { width: 11906, height: 16838, orientation: PageOrientation.LANDSCAPE }, margin: { top: 1000, bottom: 1000, left: 1440, right: 1440 } } };

const doc = new Document({
  creator: '[YOUR NAME]',
  title: 'Crowdfund project report',
  features: { updateFields: true },
  styles: {
    default: { document: { run: { font: FONT, size: 22 } } },
    paragraphStyles: [
      { id: 'Heading1', name: 'Heading 1', basedOn: 'Normal', next: 'Normal', quickFormat: true, run: { font: FONT, size: 34, bold: true, color: GREEN }, paragraph: { spacing: { before: 240, after: 200 }, keepNext: true, outlineLevel: 0 } },
      { id: 'Heading2', name: 'Heading 2', basedOn: 'Normal', next: 'Normal', quickFormat: true, run: { font: FONT, size: 27, bold: true, color: GREEN }, paragraph: { spacing: { before: 280, after: 120 }, keepNext: true, outlineLevel: 1 } },
      { id: 'Heading3', name: 'Heading 3', basedOn: 'Normal', next: 'Normal', quickFormat: true, run: { font: FONT, size: 23, bold: true }, paragraph: { spacing: { before: 200, after: 100 }, keepNext: true, outlineLevel: 2 } },
    ],
  },
  numbering: { config: [
    { reference: 'bullets', levels: [{ level: 0, format: LevelFormat.BULLET, text: '•', alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 540, hanging: 270 } } } }] },
    { reference: 'numbers', levels: [{ level: 0, format: LevelFormat.DECIMAL, text: '%1.', alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 540, hanging: 360 } } } }] },
    { reference: 'shots', levels: [{ level: 0, format: LevelFormat.DECIMAL, text: '%1.', alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 540, hanging: 360 } } } }] },
  ] },
  sections: [
    { properties: portrait, children: cover },
    { properties: portrait, footers: { default: footer }, children: C },
    { properties: landscape, footers: { default: footer }, children: L },
    { properties: portrait, footers: { default: footer }, children: D },
    { properties: landscape, footers: { default: footer }, children: T },
    { properties: portrait, footers: { default: footer }, children: R },
  ],
});

Packer.toBuffer(doc).then((buf) => {
  fs.writeFileSync(OUT, buf);
  console.log(`Wrote ${OUT}: ${figNo} figures, ${tabNo} tables, ${testRows.length} test rows, ${screenshots.length} screenshot placeholders`);
});
