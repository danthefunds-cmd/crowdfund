# Diagrams

PNG images used in the project report and presentation, with their sources.

| Image | Source | What it shows |
|---|---|---|
| `use-case.png` | `src/use-case.mmd` | Actors (visitor/donor, registered user, admin, external wallets) and use cases |
| `class.png` | `src/class.mmd` | Eloquent models, payment-method classes and support classes in `crowdfund-api/app` |
| `erd.png` | `src/erd.mmd` | Application tables, columns, keys and foreign keys, generated from the migrated MySQL schema |
| `erd-framework.png` | `src/erd-framework.mmd` | Laravel's own support tables (sessions, cache, jobs, …) |
| `architecture.png` | `src/architecture.mmd` | How the React site, the Laravel API, MySQL and storage connect |
| `navigation.png` | `src/navigation.mmd` | Hash routes of the React site and how users move between them |
| `donation-sequence.png` | `src/donation-sequence.mmd` | The backup route ("Other ways to pay"): money sent to the owner's own number, then owner confirmation |
| `online-payment-sequence.png` | `src/online-payment-sequence.mmd` | The main route, "Pay with mobile money": Modem Pay (test mode) checkout and its signed webhook |
| `donation-states.png` | `src/donation-states.mmd` | Donation statuses (Pending, Confirmed, Rejected), by owner, admin or the Modem Pay webhook |
| `fund-states.png` | `src/fund-states.mmd` | Fund statuses (Pending, Active, Completed, Hidden) |
| `wireframe-*.png` | `src/wireframes/*.html` | Low-fidelity wireframes of the main screens |

`*.svg` files are vector copies of the Mermaid diagrams.

## Re-render

Needs Node.js and Chromium or Chrome (set `CHROME=/path/to/browser` if it isn't found).

```bash
cd docs/diagrams
npm install          # installs Mermaid locally
npm run render       # all diagrams
node render.mjs erd  # just one
```

## ERD = the migrations

`src/erd.mmd` and `src/erd-framework.mmd` are written by `crowdfund-api/scripts/erd.php`, which reads
`information_schema` of the migrated MySQL database (read only): every table, column, exact type,
nullability, default, foreign key with its delete rule, and unique index. It stops if a table or
foreign key appears that it doesn't describe. After changing a migration:

```bash
cd crowdfund-api
php artisan test                                 # leaves crowdfund_test fully migrated
DB_DATABASE=crowdfund_test php scripts/erd.php
cd ../docs/diagrams && node render.mjs erd erd-framework
```
