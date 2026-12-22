# Folio · Personal Finance Tracker

Folio is a private Ethiopian birr (ETB) ledger for recording income and expenses, checking a weekly spending target, and exploring cash flow over time. The application uses React, Vite, Material UI dialogs, Recharts, Express and PostgreSQL.

![Weekly overview in dark mode with sample data](docs/overview-dark.png)

[Sign-in screen in dark mode](docs/login-dark.png) · [Engineering report](AUDIT.md)

## Run with persistent records

Use [http://localhost:5173](http://localhost:5173) for your accounts and transactions. The local API writes to **finance-tracker → Schemas → public → Tables** in PostgreSQL.

Use Node 24.15 or newer in the Node 24 line and npm. Run these commands from the repository root.

```sh
npm ci
npm --prefix backend ci
npm --prefix frontend ci
```

1. Install the dependencies above and start PostgreSQL. Use an existing database named `finance-tracker`, or create it once in pgAdmin. PostgreSQL 18 was used for local verification.
2. Create `backend/.env` from [the backend example](backend/.env.example). Keep any existing configuration. On PowerShell, the following creates the file if it is absent and fills in a random signing key without printing it.

   ```powershell
   if (-not (Test-Path -LiteralPath backend/.env)) {
     $key = node -e "process.stdout.write(require('node:crypto').randomBytes(48).toString('hex'))"
     (Get-Content backend/.env.example) -replace '^JWT_SECRET=$', "JWT_SECRET=$key" | Set-Content -Encoding ascii backend/.env
     Remove-Variable key
   }
   ```

3. In the ignored `backend/.env`, set `PGHOST`, `PGPORT`, `PGDATABASE`, `PGUSER` and `PGPASSWORD`. Quote passwords with special characters. Keep real values out of `.env.example`. Alternatively set `DATABASE_URL`. Use a random `JWT_SECRET` of at least 32 bytes. Replacing a signing key invalidates old bearer tokens.
4. Run `npm --prefix backend run db:setup` to verify the connection and apply the versioned SQL migrations. The PostgreSQL role needs permission to create tables in the default `public` schema. The API also checks migrations on startup. Start the API in one terminal and the frontend in another.

   ```sh
   npm --prefix backend run dev
   ```

   ```sh
   npm --prefix frontend run dev
   ```

5. Visit [the app](http://localhost:5173) and sign in or create an account. Application accounts are separate from PostgreSQL roles. The development API defaults to [localhost on port 8000](http://localhost:8000/health). Use the same hostname for both services. Change `frontend/.env` only when you need to override `VITE_API_URL`.

## Navigation and account settings

The sticky navigation bar shows **Overview** and **Transactions**. Select your initials at the top right to open the account menu. You can also use the arrow keys to move through the menu and Escape to close it.

- **Profile** displays your email and join date. Edit your full name and select **Save changes** to update it in PostgreSQL.
- **Settings** lets you select Light, Dark or System, manage your weekly budget and change your password. Theme choices apply to this browser. The moon or sun in the navigation bar also switches themes.
- **Log out** ends your current session.

To update your password, choose **Settings → Change password**. Enter your current password and confirm the new one. A password change or reset ends existing sessions for this account, including bearer tokens. Sign in again with the new password. Local files containing initial login details will still contain the previous password.

### Forgotten password

The local installation uses a code from the project terminal. There is no outbound email service.

1. On the login screen choose **Forgot password?**
2. If you operate this tracker, run the following command in a private terminal at the project root. On a shared installation, the administrator should verify the account owner first and deliver the code privately.

   ```sh
   npm --prefix backend run password:code
   ```

3. Enter the account email at the prompt. Copy the code into the form with that email and enter your new password twice. The code expires in 15 minutes and works once. Generating a new code replaces the previous one.
4. Sign in with your new password. The temporary preview has fixed credentials and disables password changes.

## PostgreSQL schema and sample data

The [initial migration](backend/migrations/001_ledger.sql) defines the tables, foreign keys, constraints and indexes. The [migration runner](backend/src/db.js) records applied SQL files in `public.migrations`. Repeated setup skips completed migrations.

The [password migration](backend/migrations/002_passwords.sql) adds an authentication version, a reset code digest and its expiration to `public.users`. It preserves existing accounts and balances.

In pgAdmin, refresh **Databases → finance-tracker → Schemas → public → Tables**. Open the Query Tool on `finance-tracker` and rerun this query after registering to see the newest accounts first.

```sql
SELECT name, email, created_at FROM public.users ORDER BY created_at DESC;
```

The `public.transactions` table stores ledger entries. The `user_id` column links each entry to `public.users.id`. The `public.sessions` table stores browser sessions.

The [seed file](backend/seeds/sample.sql) contains 120 fictional ETB transactions spanning twelve weeks. The [seed command](backend/scripts/seed.js) targets one **existing** account. To keep sample data separate, first register a second account in the app and substitute its email in this command.

```sh
npm --prefix backend run db:seed -- --email=your-account@example.com
```

Refresh the dashboard after importing. An empty account with no weekly target gets an ETB 8,500.00 budget. Existing budgets, transactions and edits are preserved. Repeating the command skips existing seed entries and restores any missing ones. The temporary preview uses the same SQL file automatically.

To import through pgAdmin instead, open the Query Tool for `finance-tracker`. Start with the following two lines, paste the entire sample SQL file below them, append `COMMIT;` and execute the combined script. Replace the example email first.

```sql
BEGIN;
SET LOCAL app.seed_email = 'your-account@example.com';
```

The result shows whether the account was found, how many entries were inserted and whether a budget was added.

### Optional import from the previous MongoDB version

If you have a legacy database, take a backup and pause writes to it. Configure a read-only `MONGODB_URI` with the source database name in the private backend environment alongside the PostgreSQL destination. Run `npm --prefix backend run db:import` once with development dependencies installed. It copies users, bcrypt hashes, weekly budgets, transactions, notes, IDs and timestamps. Duplicate keys, invalid rows or missing owners roll back the entire import. The source stays unchanged. Sessions are excluded. Verify totals in the new ledger, then remove the source connection string. Skip this step for new accounts.

## Using the ledger

- **Overview** shows Monday through Sunday in the browser's time zone. The totals compare the selected week with the preceding week. The small trend lines use the same eight weeks as the cash flow chart. Switch the chart between income and expenses or net flow. The recent list always shows the five newest entries across all dates.
- **Weekly budget** sets one recurring spending target per account. Editing the target changes the comparison for all weeks. Select a category to inspect the underlying expenses.
- **Transactions** supports add, edit and confirmed deletion. Search categories and notes, sort by amount or date, or expand **Filters** to narrow by exact category and dates. Press **Apply** to update the list. **Export CSV** includes every row matching the applied filters, across all pages.
- Amounts, budgets and CSV exports use Ethiopian birr (ETB). The existing `amount_cents` and `weekly_budget_cents` columns store integer hundredths of a birr. Net flow measures the selected week's income minus expenses. No exchange-rate conversion is applied. Only import historical data already denominated in birr.

## API

Routes below are relative to Express. The development SPA sends `X-Session: cookie` with credentials on every request. Browser registration and login issue an HttpOnly cookie and return the account. Browser logout revokes that session. Other clients may omit the header on login or registration and pass the resulting JWT in `Authorization: Bearer <token>`. JWTs expire according to `JWT_EXPIRES_IN` and are independent of browser logout.

| Method and path | Behavior |
| --- | --- |
| `GET /health` | Returns 200 when a PostgreSQL query succeeds and 503 otherwise |
| `POST /auth/register` | Accepts name, email and password. Use at least eight characters and at most 72 UTF-8 bytes for new passwords |
| `POST /auth/login` | Accepts email and password |
| `GET /auth/me` | Retrieves the current account, including its weekly budget |
| `PATCH /auth/profile` | Updates only the authenticated user's `name` and returns the updated profile |
| `POST /auth/logout` | Ends the current cookie session |
| `PUT /auth/password` | Requires authentication, `currentPassword` and `newPassword`. Returns 204 on success |
| `POST /auth/reset-password` | Accepts `email`, a single-use `code` and `newPassword`. Returns 204 on success |
| `PUT /auth/budget` | Accepts a positive ETB amount in `amount` or `null` to remove the target |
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

Run from the repository root. The API and browser suites start isolated databases. Browser checks require Chrome or a Chromium executable provided through `CHROME_PATH`. The optional `npm run demo` preview uses a temporary database with fictional data. Always use [the persistent tracker](http://localhost:5173) for personal records.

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

The demo and browser tests each build the frontend in a temporary directory and remove it on shutdown. Only `npm run build` writes to `frontend/dist`.

The browser suite checks navigation, registration, login, session restoration, transactions, reports, budgeting, filters, pagination, export content, overflow, console output and automated accessibility rules. Run `npm run test:e2e -- --screenshots` to refresh the dark overview and login screenshots in `docs/`.

## Deployment and data compatibility

- Serve `frontend/dist` over HTTPS. Production builds default to `/api`. Forward that prefix to Express with the prefix removed. Alternatively, configure a same-site HTTPS API origin with `VITE_API_URL` at build time. Never put secrets in Vite variables.
- Run `npm --prefix backend start` with `NODE_ENV=production`, private PostgreSQL connection settings, a signing key, and exact comma-separated HTTPS frontend origins in `CORS_ORIGINS`. The API binds to loopback by default. Set `HOST` explicitly in containers. The browser session lasts seven days. SameSite=Lax cookies require same-site hosting. An unrelated frontend domain needs a same-site API proxy.
- Configure `TRUSTED_PROXIES` only when necessary with the exact IP addresses of trusted reverse proxies that sanitize forwarded headers. The default limit for registration, login and password operations combined is 15 requests per 15 minutes per IP. The API also limits each IP to 240 requests per minute. Use a shared limiter store before running multiple replicas.
- Apply the SQL files in `backend/migrations` through the provided runner. The migration ledger is `public.migrations`. PostgreSQL startup uses an advisory lock and a transaction. Use a dedicated PostgreSQL role and verified backups for production.
- For rollback to MongoDB, pause writes, preserve a PostgreSQL backup and reconcile any post-cutover changes before switching. The earlier MongoDB release cannot read PostgreSQL records. Do not drop the SQL schema or remove the original database during rollback.
- Configure backups, restore drills, TLS, monitoring and frontend security headers at the deployment layer. Avoid recording personal search terms, credentials, request bodies or tokens in proxy logs.
