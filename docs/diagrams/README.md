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
| `donation-sequence.png` | `src/donation-sequence.mmd` | A donation from payment to owner confirmation |
| `donation-states.png` | `src/donation-states.mmd` | Donation statuses (Pending, Confirmed, Rejected) |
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

The ERD source was generated from `information_schema` after `php artisan migrate`, so it
lists every column of every table with its exact MySQL type. If a migration changes, update
`src/erd.mmd` to match.
