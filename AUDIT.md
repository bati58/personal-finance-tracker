# Finance tracker engineering review

## Account controls and themes

The [password migration](backend/migrations/002_passwords.sql) preserves existing sessions until the user changes or resets their password. Both operations remove the account's stored sessions, increment its token version and clear pending codes in the same database transaction. The operator issues a 15-minute code through a local command because the app has no email provider. PostgreSQL stores the digest. Only the issuing terminal prints the code. The design follows the [OWASP password recovery guidance](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html).

Light and dark palettes cover sign-in, navigation, charts, tables and dialogs. The preference persists per browser. The header stays visible while navigating long histories.

## ETB and sample data

The current application uses Ethiopian birr (ETB) for ledger entries, budgets, analysis and CSV exports. The existing integer columns retain hundredth-unit precision. No exchange rate was applied. See the [schema and sample import guide](README.md#postgresql-schema-and-sample-data) for the account-specific SQL seed.

The expanded seed covers twelve weeks and thirteen categories. On PostgreSQL 18, the first run inserted 120 sample records and the second inserted zero. The checks cover 20 backend tests, 9 frontend tests and a Chrome workflow with empty, populated and over-budget dashboards.

## PostgreSQL follow-up

The current storage layer uses PostgreSQL and `pg`. The MongoDB details in the original review below describe the earlier release at `9fb0093`. See [the current setup and import instructions](README.md#run-with-persistent-records).

- The application uses PostgreSQL's default `public` schema. The first transactional migration creates the tables, foreign keys, unique emails, integer amount constraints and indexed history. API IDs remain compatible with legacy records.
- A one-time import tool reads MongoDB with the development-only driver. The import is atomic and retains the source. The app checks expiry on every session lookup and clears expired rows during session creation.
- All 16 backend tests passed in isolated PostgreSQL using PGlite. The Chrome workflow and accessibility checks also passed. A separate native PostgreSQL 18 smoke test covered repeated migration, registration, transaction creation, search, weekly reporting, cursor-based CSV streaming and deletion.
- A live registration and ETB entry were verified through the browser and by querying `public.users` and `public.transactions` independently. Reload and sign-in preserved the entry. The verification records were removed afterwards.

## Original modernization review

Baseline `16f1735` on main. The working tree was clean. Development is on `modernization/finance-tracker`.

## Implementation checklist

- [x] Inventory source, lockfiles, configuration, tests and delivery setup
- [x] Trace authentication, transaction CRUD, filtering, rendering and weekly reporting
- [x] Review architecture, frontend, API, security boundaries, schema and indexes
- [x] Identify product gaps and prioritize implementation
- [x] Critical — protect configuration, authentication, stored amounts, dates and ownership
- [x] High — fix mutation feedback, stale requests, history limits and weekly boundaries
- [x] High — modernize navigation, forms and responsive layouts
- [x] Medium — add spending analysis, budget tracking and filtered exports
- [x] Verify with unit, API, database and browser tests and optimize the build
- [x] Document operations, compatibility and remaining deployment checks

## Baseline findings

| Priority | Evidence | Planned verification |
| --- | --- | --- |
| Critical | The example environment shipped a usable signing key. Startup continued without a key. Errors could expose database details. Tokens lived in local storage. | Fail closed, test sessions, generic errors, auth limits and cross-account access. |
| Critical | Coercion accepted non-money inputs, fractional cents and invalid dates. A zero limit bypassed pagination. | Reject invalid requests before writes. Exercise the real MongoDB schema and reads. |
| High | After successful edits and deletes, an undefined variable stopped refresh and triggered a failure message. Uncancelled requests could race. | Check saved values, filtered results, deletion and report refresh in a browser. |
| High | History ended at 200 records. Equal timestamps had unstable ordering. Reports loaded every recent and future record and used UTC while forms used local time. | Exercise page boundaries, local Mondays, daylight saving and indexed queries. |
| Medium | Add and edit forms diverged. Users lacked a full export, a spending target and a category breakdown. | Reuse forms, test export scope and totals, and inspect desktop and phone layouts. |

The product is an individual ledger. Each account owns its records. Adding administrator access to private finances would require a separate product decision.

## Delivery report

### Architecture and behavior

The original application used React 18, Material UI, Recharts, Axios and Vite 5 with an Express 4 API and Mongoose 8. MongoDB stored per-user credits and debits as cents. The existing app supported registration, login, CRUD and basic weekly reports. Its tests covered five API cases and one sign-in render.

The revised app keeps React, Recharts and MongoDB. Express 5 forwards async errors to a common handler. Mongoose 9 and Zod 4 handle persistence and request validation. The browser now uses native fetch, request cancellation and shared error handling. The API retains the original transaction array, default weekly array and bearer-token client flow. The UI adds notes, date and amount sorting, paginated history, full filtered CSV export, week navigation, category drill-down and a recurring weekly budget.

| Module | Responsibility and changes |
| --- | --- |
| `backend/src/app.js`, `config.js`, `server.js` | Startup validation, security headers, explicit origins, IP limits, readiness, safe errors, logging and shutdown |
| `backend/src/middleware/`, `validators/` | Session and bearer authentication, normalized accounts, strict IDs, timestamps, amounts, filters and pagination |
| `backend/src/services/`, `routes/` | Split persistence and reporting logic from HTTP handlers. Apply account ownership to every data path |
| `backend/src/db.js`, `models/` | Add missing indexes, session expiry and optional fields |
| `frontend/src/App.jsx`, `api.js`, `hooks/useResource.js` | Restore sessions, expire them across tabs, cancel obsolete reads and expose retries |
| `frontend/src/components/`, `finance.js`, CSS and `public/` | Reusable forms and confirmations, local dates, currency formatting, weekly charts, budget controls, responsive history and an original illustrated sign-in screen |
| `tests/browser.mjs`, `scripts/demo.mjs`, `scripts/local-web.mjs` | Browser checks and the local preview share a build helper. Each run uses its own temporary frontend build and isolated database. |

### Data integrity and migration

The API converts validated decimal input to cents once. It rejects invalid IDs, blank categories, fractional cents, invalid or inverted dates and unbounded page sizes. Lists sort by the selected field and then by ID to stabilize equal values. Detailed weekly aggregation uses calendar boundaries in the requested time zone, including daylight saving changes. The default API time zone remains UTC.

The optional fields are `transactions.note` and `users.weeklyBudgetCents`. An additional session collection holds token digests, owner IDs and expiry timestamps. Its TTL index removes expired sessions, and authentication checks expiry independently. Added compound indexes cover owner/date/ID and owner/type/date/ID. Startup creates indexes without deleting custom ones or rewriting existing records. No hosted database was accessed. The [setup and rollback guide](README.md#deployment-and-data-compatibility) describes the deployment implications.

### Security and compatibility

The example key is retired. Legacy browser tokens are removed on first load and users sign in again. New browser sessions use revocable opaque cookies. Production adds Secure and the host-only cookie prefix. Cookie requests require a custom header, and the allowlist rejects unknown browser origins. Browser storage contains only a session-presence timestamp. API clients may continue using expiring bearer tokens. Password hashes are excluded from normal model queries. New bcrypt inputs are limited to 72 UTF-8 bytes, with compatibility retained for old login inputs. Consult the [OWASP password storage guidance](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html#bcrypt) for the input limit.

Helmet, bounded JSON, fixed error messages, request throttling and credential-free logging follow the [Express production security guidance](https://expressjs.com/en/advanced/best-practice-security/). Export quotes text fields, escapes embedded quotes and prefixes formula-like text. Keep exported files private and treat spreadsheet imports as untrusted data.

### Performance

The old production build emitted one 819.64 kB JavaScript bundle (255.17 kB gzip). The revised sign-in entry is 153.60 kB (51.07 kB gzip). The dashboard, chart library and dialog load separately. These measurements cover the initial JavaScript file only. History loads five recent or fifteen paginated entries. Reporting groups eight bounded weeks in MongoDB. CSV generation uses a database cursor and stream, while the browser buffers the download as a Blob.

### Verification

Tests used local Node 24.21, npm 11.19 and isolated MongoDB 7.0.24 instances. The first backend run overlapped dependency changes and was inconclusive. The updated MongoDB driver failed under Jest. Switching to the Node test runner retained the original assertions and removed the affected Jest dependency tree. Frontend checks caught an ambiguous password selector, an unavailable font import, a chart sizing warning and narrow-screen overflow. These were fixed and rerun.

| Command | Final observation |
| --- | --- |
| `npm run lint` | Biome checked 45 files across application, tests and preview code with no diagnostics |
| `npm test` | 16 backend and 7 frontend tests passed. The upgrade test preserved a legacy transaction and custom index, checked production cookie flags and verified readiness status on disconnection |
| `npm run build` | Vite production build passed with no oversized chunk warning |
| `npm run test:e2e` | Chrome passed registration, sign-in, reload, local CRUD, budget changes, weekly navigation, filters, pagination, CSV content and sign-out. No browser errors or warnings. Automated axe WCAG 2.1 A/AA rules returned no violations on captured screens |
| `npm run demo -- --check` | Preview opened the sample account and verified its remaining weekly budget |
| `npm audit`, `npm --prefix backend audit`, `npm --prefix frontend audit` | All three reported zero findings at verification time. The original backend and frontend lockfiles reported 23 and 21 respectively |
| `git diff --check` | No whitespace errors |

### Remaining checks before public deployment

- This branch has no public deployment. Validate real reverse proxy headers, origin and cookie settings in staging. Run backup restoration and index build tests against a representative dataset before rollout.
- Rate limits are process-local. Introduce shared rate-limit storage for multiple API instances. Measure deep offset paging, substring search and large export memory use with realistic data volumes.
- The browser checks cover Chrome at 320–1440 CSS pixels. Test Safari, Firefox, physical devices, keyboard navigation and screen readers separately. Automated accessibility and dependency scans have limited scope.
- The codebase remains JavaScript with no standalone static type-checking suite. Consider incremental type checking, a password recovery flow with verified email, and migration to a memory-hard password hash before wider use.
- The product assumes one currency, a recurring weekly spending target and individual account ownership. Multiple currencies would require explicit exchange-rate and historical valuation rules.
