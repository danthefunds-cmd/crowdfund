# Crowdfund

A crowdfunding website for The Gambia. People start a fund for a medical bill, school fees,
an emergency or a community project. Donors give with **one main button, "Pay with mobile money"**:

- They pick a fund and an amount, tap the button, and choose **Wave, AfriMoney or QMoney on Modem Pay's
  page**; the site doesn't show the wallets as separate choices. The donation is confirmed automatically
  by Modem Pay's signed webhook. This runs in **test mode** only (no real money); the money is recorded
  per fund and the admin records **simulated payouts** to the owner's **payout number**.
- As a backup, a small **"Other ways to pay"** link (closed by default) lets a donor send money themselves
  to the owner's own number and enter the transaction details on the site. Such a donation stays
  **Pending** until the owner sees the money in their wallet and confirms it. The wallets offer no public
  way to check a payment, so these transaction IDs are verified by hand by the owner (or an admin).

Only **Confirmed** donations count toward a fund's total.

| Folder | What it is |
|---|---|
| `crowdfund-api/` | Laravel 13 API (PHP), MySQL, Sanctum bearer tokens |
| `crowdfund-ui/` | React 19 single-page site built with Vite |
| `docs/` | Project documents: API reference, test results, diagrams |
| `setup-db.sh` | Creates the MySQL database and user |

| Document | What it is |
|---|---|
| [`docs/API.md`](docs/API.md) | Every endpoint: method, URL, purpose, who may use it, real example requests and responses |
| [`docs/TESTING.md`](docs/TESTING.md) | Test table from a real run (expected and actual result per test), failures met and how they were fixed |
| [`docs/diagrams/`](docs/diagrams/) | Use case, class, ERD, architecture, navigation, sequence and state diagrams, low-fidelity wireframes |

## Features

- Browse and search funds by category; fund pages with progress, recent confirmed donations and one "Pay with mobile money" button.
- Accounts (register, log in), profile, and the user's own **payout numbers** (Wave, AfriMoney or QMoney) on My account.
  Gambian numbers are checked on the server and in the browser: 9 digits starting 87 (Africell),
  83 (QCell) or 86 (Comium), or 7-digit Gamcel numbers starting 9. AfriMoney needs an 87 number,
  QMoney an 83 number. Old 7-digit numbers are refused with "Use the new 9-digit number, e.g. 87 XXX XXXX".
- Start a fund (title, category, goal, story, optional photo). New funds wait for admin approval.
- Backup ("Other ways to pay"): send money to the owner's own number, then record the amount, transaction ID,
  the number paid from and the payment time, with an optional screenshot. A transaction ID can be used only
  once across all donations.
- Owners: **My funds** with "Donations waiting for you" (Confirm / Reject). Donors: **My donations**.
- Every donation status change is logged (who, when, old and new status).
- Report a fund. Admin area: overview, users (suspend), funds (approve / hide / show),
  donations, optional tips, reports.
- **Pay with mobile money** (Modem Pay, test mode only): the one main button on every live fund page, in the
  donate sheet and in the home page's Donate card, also for funds whose owner has no payout number. The donor
  never sees a number: tapping Pay goes straight to Modem Pay's page, where they choose Wave, AfriMoney or
  QMoney ([details below](#modem-pay-optional-test-mode-only)).
- **Payouts**: per fund, money collected online, paid out to the owner and the balance. The admin records
  payouts on the admin **Payouts** page; owners see the figures on **My funds**. In test mode payouts are
  simulated: no money moves.
- Photos are resized on the server to small WebP files; the site is gzipped and cached for slow connections.

## Requirements

| Tool | Version used | Notes |
|---|---|---|
| PHP | 8.5 (8.3 or newer) | extensions: `pdo_mysql`, `gd` (with WebP), `exif`, `mbstring`, `openssl`, `fileinfo`, `zlib`, `curl`, `xml`, `bcmath`, `intl` |
| Composer | 2.x | |
| MySQL | 8.4 | |
| Node.js | 26 (22 LTS or newer) | npm 11 |
| Python | 3.x | only to rebuild `docs/TESTING.md` |
| Chromium or Chrome | any recent | only to redraw the diagrams |

On Ubuntu, `php -m` lists the installed PHP extensions.

## 1. Create the database

```bash
bash setup-db.sh
```

It asks for a new password for the MySQL user `crowdfund` (hidden), then runs `sudo mysql` to
create the `crowdfund` database and that user. Use the same password in `.env` below.

Without sudo, run the same SQL as a MySQL admin (e.g. root in MySQL Workbench), with your own password:

```sql
CREATE DATABASE IF NOT EXISTS crowdfund CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER IF NOT EXISTS 'crowdfund'@'localhost' IDENTIFIED BY 'choose-a-password';
GRANT ALL PRIVILEGES ON crowdfund.* TO 'crowdfund'@'localhost';
```

Grant to `'crowdfund'@'localhost'` exactly: the app connects from this machine, and MySQL uses that
account even if a `'crowdfund'@'%'` account also exists.

## 2. Set up the API

```bash
cd crowdfund-api
composer install
cp .env.example .env
php artisan key:generate
```

Edit `crowdfund-api/.env`:

| Setting | Value |
|---|---|
| `DB_DATABASE` / `DB_USERNAME` | `crowdfund` (already set) |
| `DB_PASSWORD` | the password you chose in step 1 |
| `APP_ENV` / `APP_DEBUG` | `local` / `true` on your computer; `production` / `false` when others can reach it |
| `PLATFORM_WAVE`, `PLATFORM_AFRIMONEY`, `PLATFORM_QMONEY` | optional: the platform's own numbers for tips. Leave empty to turn tips off |
| `MODEMPAY_SECRET_KEY`, `MODEMPAY_PUBLIC_KEY`, `MODEMPAY_WEBHOOK_SECRET` | optional, test keys only: see [Modem Pay](#modem-pay-optional-test-mode-only). Leave empty to turn online payment off |

Never commit `.env` (it is in `.gitignore`).

**After changing `.env`, restart the server.** `php artisan serve` reads `.env` when it starts.
Without `--no-reload` it restarts itself when `.env` changes; with `--no-reload` (used below, and
needed for `PHP_CLI_SERVER_WORKERS`) it keeps the old values until you stop it (Ctrl+C) and start it
again.

```bash
php artisan migrate
php artisan storage:link      # serves uploaded fund photos at /storage
```

## 3. Set up the website

```bash
cd crowdfund-ui
npm install
```

No `.env` is needed: the site calls the API at `/api` on its own address.

## 4. Run it

**For development** (two terminals; the site reloads as you edit):

```bash
cd crowdfund-api && php artisan serve          # API on http://localhost:8000
cd crowdfund-ui  && npm run dev                # site on http://localhost:5173 (forwards /api to :8000)
```

Open <http://localhost:5173>.

**Site and API on one address** (what you share, e.g. through a tunnel):

```bash
cd crowdfund-ui  && npm run build              # builds the site into crowdfund-api/public/app
cd crowdfund-api && php artisan serve --no-reload
```

Open <http://localhost:8000>. `php artisan serve` uses `crowdfund-api/server.php`, which adds cache
headers and gzip. Add `PHP_CLI_SERVER_WORKERS=4` to `.env` (it needs `--no-reload`) so several
requests are served at once. Run `npm run build` again after changing the site, and restart
`php artisan serve` after changing `.env` (with `--no-reload` it does not pick up changes by itself).

To share it for a demo with a Cloudflare quick tunnel (after installing `cloudflared`):

```bash
cloudflared tunnel --url http://localhost:8000
```

## 5. Create the admin account

```bash
cd crowdfund-api
php artisan admin:create
```

It asks for a name, email and password (typed twice, hidden). If the email already belongs to a
user, that user becomes an admin with the new password. Log in at **Admin** in the site's footer
(`#/admin`).

Alternatively, `php artisan db:seed` (add `--force` when `APP_ENV=production`) creates a test user (`test@example.com`) and an admin
(`SEED_ADMIN_EMAIL`, default `admin@example.com`). Their passwords come from `SEED_USER_PASSWORD` and
`SEED_ADMIN_PASSWORD` in `.env` (at least 12 characters), or are generated and printed once.

## 6. Run the tests

The tests use their own MySQL database, `crowdfund_test`, and wipe it on every run. Your real
`crowdfund` database is never used: `phpunit.xml` forces `crowdfund_test`, and `tests/TestCase.php`
stops if the database name doesn't end in `_test`.

Once, a MySQL admin (e.g. root in MySQL Workbench) creates the database and lets the app's user use it:

```sql
CREATE DATABASE IF NOT EXISTS `crowdfund_test` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
GRANT ALL PRIVILEGES ON `crowdfund_test`.* TO 'crowdfund'@'localhost';
```

Then (no root or sudo needed):

```bash
cd crowdfund-api
bash scripts/setup-test-db.sh     # checks that DB_USERNAME can use crowdfund_test
php artisan test
```

The results table in [`docs/TESTING.md`](docs/TESTING.md) is built from a real run:

```bash
php artisan test --log-junit /tmp/junit.xml
python3 scripts/test-table.py /tmp/junit.xml ../docs/TESTING.md
```

Website checks:

```bash
cd crowdfund-ui
npm run lint
npm run build
```

Browser check of online payments and payouts, in headless Chromium at desktop (1280×900) and phone
(390×844) sizes. It runs a copy of the app on the **test** database (which it wipes and seeds with
made-up data) and makes real Modem Pay **test-mode** payment intents with the key in `.env`:

```bash
cd crowdfund-api
DB_DATABASE=crowdfund_test php scripts/browser-seed.php > /tmp/seed.json
(cd public && DB_DATABASE=crowdfund_test DB_URL= php -S 127.0.0.1:8077 ../server.php) &
node ../crowdfund-ui/scripts/browser-check.mjs http://127.0.0.1:8077 /tmp/seed.json /tmp/browser-out
kill %1
```

## Useful commands

| Command (in `crowdfund-api`) | What it does |
|---|---|
| `php artisan admin:create` | Create an admin or make a user an admin |
| `php artisan images:compress-funds` | Convert older fund photos to small WebP files |
| `php artisan images:webp in.jpg out.webp --width=1200 --max-kb=97` | Convert any image to WebP |
| `php artisan route:list --path=api` | List the API endpoints |

## Modem Pay (optional, test mode only)

**Pay with mobile money** is the one main payment button on every live fund page, in the donate sheet and
in the home page's Donate card, including funds whose owner has saved no payout number. The donor picks a
fund and an amount and taps Pay; the site creates a Modem Pay payment intent and sends them straight to
Modem Pay's checkout page, where they choose Wave, AfriMoney or QMoney. They never type or see the owner's
number. Sending money to the owner's own number is only a backup, under a closed "Other ways to pay" link. The donation stays
**Pending** until Modem Pay's signed webhook reports `charge.succeeded` for the right amount; then
it is confirmed automatically (logged as "system"). A failed charge leaves it Pending; a
cancelled or expired payment rejects it. Money sent to the owner's own number still needs the owner to confirm.

It is **test mode only**: it turns on only when `MODEMPAY_SECRET_KEY` is a test key (`sk_test_...`),
and the webhook ignores live-mode events. In test mode no real money moves, but confirmed test
donations do count toward the fund's total, so use a test fund.

1. In `crowdfund-api/.env` set `MODEMPAY_SECRET_KEY` and `MODEMPAY_PUBLIC_KEY` (Modem Pay dashboard,
   **Developers → API keys**, test mode). A restricted secret key needs the `payments:write`
   permission, or creating a payment is refused with HTTP 403.
2. The webhook address must be public https. With a Cloudflare quick tunnel to port 8000, it is
   `https://<your-tunnel>.trycloudflare.com/api/webhooks/modempay`.
3. In the dashboard: **Developers → Webhooks**, enter that address and save. Reveal the signing
   secret (Modem Pay emails you a one-time code) and put it in `.env` as `MODEMPAY_WEBHOOK_SECRET`.
   Saving the address again creates a new secret, and a quick tunnel gets a new address every time
   `cloudflared` restarts, so update both each time.
4. Restart `php artisan serve` after each change to `.env`. A server still running with an old
   webhook secret refuses every webhook with 400 "Invalid signature"; the log line
   "Modem Pay webhook refused" says why, without showing the secret.

The webhook (`POST /api/webhooks/modempay`) checks the `x-modem-signature` header: the hex
HMAC-SHA512 of the raw body, keyed with the webhook secret. Wrong or missing gives 400. Each event
is handled once; repeated deliveries return 200 and do nothing.

Tested end-to-end once against Modem Pay's test service (not live) on 4 December 2026: the signed
webhook confirmed a D100 test donation. The automated tests use simulated Modem Pay responses.

### Payouts (simulated)

Online payments land in the platform's Modem Pay account, not the owner's wallet. For each fund the
admin **Payouts** page (`#/admin/payouts`) shows the money **collected online** (confirmed Modem Pay
donations only), **paid out** to the owner and the **balance**, and lets the admin record a payout
(amount and an optional note). A payout can't exceed the balance. Owners see the same three figures on
**My funds**. In test mode a payout is only a record: **no money is transferred**.

Real payouts would need a **Modem Pay business account** (with payouts or sub-accounts) and
**identity checks** of fund owners before any money is sent to them.

## Not built yet

- Modem Pay live mode and real payouts, which need a Modem Pay business account and identity checks of
  fund owners.
- No automatic check of wallet transaction IDs with Wave, AfriMoney or QMoney (`app/Payments/Drivers/Wave.php`
  is where an API check would go).
