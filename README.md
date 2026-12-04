# Crowdfund

A crowdfunding website for The Gambia. People start a fund for a medical bill, school fees,
an emergency or a community project. Donors give with **Wave, AfriMoney or QMoney** by sending
money straight to the fund owner's own mobile-money number, then entering the transaction
details on the site. Each donation stays **Pending** until the fund owner sees the money in
their wallet and confirms it; only **Confirmed** donations count toward a fund's total.

The wallets offer no public way to check a payment, so transaction IDs are verified by hand
by the owner (or an admin). Crowdfund never holds the money.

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

- Browse and search funds by category; fund pages with progress, recent confirmed donations and the owner's payment numbers.
- Accounts (register, log in), profile, and the user's own Wave / AfriMoney / QMoney numbers.
  Gambian numbers are checked on the server and in the browser: 9 digits starting 87 (Africell),
  83 (QCell) or 86 (Comium), or 7-digit Gamcel numbers starting 9. AfriMoney needs an 87 number,
  QMoney an 83 number. Old 7-digit numbers are refused with "Use the new 9-digit number, e.g. 87 XXX XXXX".
- Start a fund (title, category, goal, story, optional photo). New funds wait for admin approval.
- Donate: amount, method, transaction ID, the wallet number paid from and the payment time,
  with an optional payment screenshot. A transaction ID can be used only once across all donations.
- Owners: **My funds** with "Donations waiting for you" (Confirm / Reject). Donors: **My donations**.
- Every donation status change is logged (who, when, old and new status).
- Report a fund. Admin area: overview, users (suspend), funds (approve / hide / show),
  donations, optional tips, reports.
- Optional **Pay online with Modem Pay**, test mode only: confirmed automatically by Modem Pay's signed webhook
  ([details below](#modem-pay-optional-test-mode-only)).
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

## Useful commands

| Command (in `crowdfund-api`) | What it does |
|---|---|
| `php artisan admin:create` | Create an admin or make a user an admin |
| `php artisan images:compress-funds` | Convert older fund photos to small WebP files |
| `php artisan images:webp in.jpg out.webp --width=1200 --max-kb=97` | Convert any image to WebP |
| `php artisan route:list --path=api` | List the API endpoints |

## Modem Pay (optional, test mode only)

Donors can choose **Pay online (Modem Pay)** instead of a wallet transfer. The site creates a
Modem Pay payment intent and sends the donor to Modem Pay's checkout page. The donation stays
**Pending** until Modem Pay's signed webhook reports `charge.succeeded` for the right amount; then
it is confirmed automatically (logged as "system"). A failed charge leaves it Pending; a
cancelled or expired payment rejects it. Wallet transfers still need the fund owner to confirm.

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

## Not built yet

- Modem Pay live mode. Online payments go to the platform's Modem Pay account, not the fund
  owner's wallet, so live use would need payouts to owners (or Modem Pay sub-accounts) first.
- No automatic check of wallet transaction IDs with Wave, AfriMoney or QMoney (`app/Payments/Drivers/Wave.php`
  is where an API check would go).
