# Folio · Personal Finance Tracker

Folio is a private USD ledger for recording income and expenses, checking a weekly spending target, and exploring cash flow over time. The application uses React, Vite, Material UI dialogs, Recharts, Express, Mongoose and MongoDB.

![Weekly overview with sample data](screenshot.png)

[Sign-in screen](screenshot0.png) · [Mobile overview](docs/overview-phone.png) · [Engineering report](AUDIT.md) · [Previous public demo](https://personal-finance-tracker-virid-nine.vercel.app/)

The previous public demo is a separate deployment. This branch has only been verified locally.

## Try the local preview

Use Node 24.15 or newer in the Node 24 line and npm. Run these commands from the repository root.

```sh
npm ci
npm --prefix backend ci
npm --prefix frontend ci
npm run demo
```

Open [the preview](http://127.0.0.1:4173) and choose **Explore sample account**. The demo starts a separate MongoDB process on loopback and loads fictional entries. It does not need Atlas or a project `.env`. The first run may download a MongoDB binary. You can point `MONGOMS_SYSTEM_BINARY` at an installed `mongod` executable.

**Only use fictional data in the preview.** All visitors to the local sample account share its ledger. Closing the server with Ctrl+C discards the entire preview database, including any accounts registered there. The normal application has no sample endpoint.

## Run with persistent records

1. Install the dependencies as above. Start a persistent MongoDB server or provision a dedicated database through your existing provider. The integration suite uses MongoDB 7.0.24.
2. Create `backend/.env` from [the backend example](backend/.env.example). Keep any existing configuration. On PowerShell, the following creates the file if it is absent and fills in a random signing key without printing it.

   ```powershell
   if (-not (Test-Path -LiteralPath backend/.env)) {
     $key = node -e "process.stdout.write(require('node:crypto').randomBytes(48).toString('hex'))"
     (Get-Content backend/.env.example) -replace '^JWT_SECRET=$', "JWT_SECRET=$key" | Set-Content -Encoding ascii backend/.env
     Remove-Variable key
   }
   ```

3. Set `MONGODB_URI` to the intended database. Ensure the account can create the declared indexes on first startup. Set a new, private random `JWT_SECRET` of at least 32 bytes if upgrading an old setup. The old example key is rejected. Replacing a signing key invalidates old bearer tokens.
4. Start the API in one terminal and the frontend in another.

   ```sh
   npm --prefix backend run dev
   ```

   ```sh
   npm --prefix frontend run dev
   ```

5. Visit [the app](http://localhost:5173) and create an account. The development API defaults to [localhost on port 8000](http://localhost:8000/health). Use the same hostname for both services. Change `frontend/.env` only when you need to override `VITE_API_URL`.

## Using the ledger

- **Overview** shows Monday through Sunday in the browser's time zone. Navigate weeks or switch the eight-week chart between income versus expenses and net flow. The recent list always shows the five newest entries across all dates.
- **Weekly budget** sets one recurring spending target per account. Editing the target changes the comparison for all weeks. Select a category to inspect the underlying expenses.
- **Transactions** supports add, edit and confirmed deletion. Search categories and notes, sort by amount or date, or expand **Filters** to narrow by exact category and dates. Press **Apply** to update the list. **Export CSV** includes every row matching the applied filters, across all pages.
- Money is recorded in USD integer cents. Net flow measures the selected week's income minus expenses.

## API

Routes below are relative to Express. The development SPA sends `X-Session: cookie` with credentials on every request. Browser registration and login issue an HttpOnly cookie and return the account. Browser logout revokes that session. Other clients may omit the header on login or registration and pass the resulting JWT in `Authorization: Bearer <token>`. JWTs expire according to `JWT_EXPIRES_IN` and are independent of browser logout.

| Method and path | Behavior |
| --- | --- |
| `GET /health` | Returns 200 when Mongoose is connected and 503 otherwise |
| `POST /auth/register` | Accepts name, email and password. Use at least eight characters and at most 72 UTF-8 bytes for new passwords |
| `POST /auth/login` | Accepts email and password |
| `GET /auth/me` | Retrieves the current account, including its weekly budget |
| `POST /auth/logout` | Ends the current cookie session |
| `PUT /auth/budget` | Accepts a positive dollar amount in `amount` or `null` to remove the target |
| `POST /transactions` | Creates a personal transaction |
| `GET /transactions` | Returns an array and an `X-Total-Count` response header |
| `GET /transactions/export.csv` | Streams filtered entries in sort order, with UTC timestamps and separate type and amount columns |
| `GET /transactions/:id` | Reads a single owned entry |
| `PUT /transactions/:id` | Updates one or more transaction fields |
| `DELETE /transactions/:id` | Deletes an owned entry and returns 204 |
| `GET /report/weekly` | Returns eight weeks ending in the selected week. Defaults to the current UTC week |

Example transaction payload

```json
{
  "type": "debit",
  "amount": "26.95",
  "category": "Groceries",
  "note": "Produce",
  "date": "2026-12-22T13:00:00+03:00"
}
```

- Types are `credit` and `debit`. Amounts accept decimal strings or JSON numbers, from 0.01 to 999999999999.99, with at most two fractional digits. Categories allow 64 characters and optional notes allow 180.
- List and export filters include `type`, `category`, literal case-insensitive `q`, `start_date`, `end_date` and `sort` (`newest`, `oldest`, `highest`, `lowest`). Dates accept ISO instants with offsets or UTC calendar dates. End dates include the full day. List pagination accepts `limit` from 1 to 500 (default 200) and a nonnegative `offset`. Export ignores pagination.
- Weekly reports accept a calendar `date`, an IANA `timezone` and optional `detail=true`. Detailed responses contain `weeks` and up to five named spending categories plus a remainder.
- Errors use an `error` object with `code`, `message` and optional validation `details`.

## Verification

Run from the repository root. The API and browser suites start isolated databases. Browser checks require Chrome or a Chromium executable provided through `CHROME_PATH`.

```sh
npm run lint
npm test
npm run build
npm run test:e2e
npm run demo -- --check
npm audit
npm --prefix backend audit
npm --prefix frontend audit
```

Screenshots are written to the ignored `test-results/` directory. The browser suite checks navigation, registration, login, session restoration, transactions, reports, budgeting, filters, pagination, export content, overflow, console output and automated accessibility rules.

## Deployment and data compatibility

- Serve `frontend/dist` over HTTPS. Production builds default to `/api`. Forward that prefix to Express with the prefix removed. Alternatively, configure a same-site HTTPS API origin with `VITE_API_URL` at build time. Never put secrets in Vite variables.
- Run `npm --prefix backend start` with `NODE_ENV=production`, a private `MONGODB_URI` and signing key, and exact comma-separated HTTPS frontend origins in `CORS_ORIGINS`. The browser session lasts seven days. SameSite=Lax cookies require same-site hosting. An unrelated frontend domain needs a same-site API proxy.
- Configure `TRUSTED_PROXIES` only when necessary with the exact IP addresses of trusted reverse proxies that sanitize forwarded headers. Default limits are 15 login or registration requests per 15 minutes and 240 API requests per minute per IP. Use a shared limiter store before running multiple replicas.
- Existing users and transactions need no backfill. Missing notes read as blank and missing budgets as unset. Startup adds the history indexes and expiry index for the new session collection. It never synchronizes away existing indexes. Test index creation on a staging copy and verify a backup before upgrading large databases.
- Roll back the application by restoring the previous release. The earlier models ignore the additive fields. Browser clients will need to sign in again. Leave the extra fields and indexes in place during rollback. Keep the new private signing key.
- Configure backups, restore drills, TLS, monitoring and frontend security headers at the deployment layer. Avoid recording personal search terms, credentials, request bodies or tokens in proxy logs.
