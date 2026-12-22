# Folio · Personal Finance Tracker

Track income and expenses in Ethiopian birr (ETB), set a weekly budget and export transactions to CSV. Folio uses React, Express and PostgreSQL.

## Setup

Install Node.js 24.15+ and PostgreSQL. Run these commands from the project root.

```sh
npm ci
npm --prefix backend ci
npm --prefix frontend ci
```

1. Create the PostgreSQL database `finance-tracker` if it doesn't exist.
2. If `backend/.env` is missing, copy [backend/.env.example](backend/.env.example) to `backend/.env`. Set `PGUSER`, `PGPASSWORD` and a random `JWT_SECRET` of at least 32 bytes.
3. Run `npm --prefix backend run db:setup` to apply the [migrations](backend/migrations) in the `public` schema.

## Run

Start each service in a separate terminal.

- **Backend** — `npm --prefix backend run dev`
- **Frontend** — `npm --prefix frontend run dev`

Open [localhost:5173](http://localhost:5173) and sign in or create an account.

## Useful commands

- **Sample data** — Replace the email in `npm --prefix backend run db:seed -- --email=you@example.com` to add [120 sample transactions](backend/seeds/sample.sql) to an existing account.
- **Password reset** — Run `npm --prefix backend run password:code` and enter the code under **Forgot password?**
- **Tests** — `npm test`
- **Production build** — `npm run build`
