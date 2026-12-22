import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const root = path.resolve(import.meta.dirname, '..');
const frontend = path.join(root, 'frontend');
const backend = path.join(root, 'backend');
const apiRequire = createRequire(path.join(backend, 'package.json'));
const uiRequire = createRequire(path.join(frontend, 'package.json'));
const { build } = await import(pathToFileURL(uiRequire.resolve('vite')).href);
const express = apiRequire('express');
const { PGlite } = apiRequire('@electric-sql/pglite');
const { connectDb, disconnectDb } = apiRequire('./src/db');

const host = '127.0.0.1';
const port = Number(process.env.DEMO_PORT || 4174);
const origin = `http://${host}:${port}`;
const outDir = path.join(frontend, 'node_modules/.cache/folio-demo');
const randomKey = () => randomBytes(32).toString('hex');

async function seed() {
  const { register } = apiRequire('./src/services/auth');
  const User = apiRequire('./src/models/User');
  const Transaction = apiRequire('./src/models/Transaction');
  const account = await register({
    name: 'Sam Rivera',
    email: 'sam@example.test',
    // Public fixture for the isolated, disposable demo only.
    password: 'FolioDemo2026!'
  });
  await User.setBudget(account.id, 85000);

  const entries = [];
  function add(category, type, amountCents, weeks = 0, note = '') {
    const date = new Date();
    date.setDate(date.getDate() - 7 * weeks);
    entries.push({ category, type, amount: amountCents, date, note });
  }
  for (let i = 1; i < 8; i++) {
    add('Freelance', 'credit', [0, 165000, 86000, 190000, 125000, 145000, 110000, 155000][i], i);
    add('Housing', 'debit', [0, 75000, 35000, 125000, 74000, 42000, 73000, 58000][i], i);
  }
  add('Salary', 'credit', 225000, 0, 'Monthly payroll');
  add('Groceries', 'debit', 13680, 0, 'Fresh market');
  add('Transport', 'debit', 6200, 0, 'Transit pass');
  add('Dining', 'debit', 8450, 0, 'Lunch with family');
  add('Utilities', 'debit', 12300, 0, 'Electricity');
  add('Shopping', 'debit', 7499, 0, 'Running shoes');
  for (const entry of entries) await Transaction.create(account.id, entry);
  return account.id;
}

let server;
async function stop() {
  server?.close();
  await disconnectDb();
}

try {
  process.chdir(backend);
  // The preview never reads the application's database or any existing signing key.
  Object.assign(process.env, {
    NODE_ENV: 'development',
    FOLIO_DEMO: 'true',
    CORS_ORIGINS: origin,
    JWT_SECRET: randomKey(),
    VITE_LOCAL_DEMO: 'true',
    VITE_API_URL: '/api'
  });
  await connectDb(new PGlite());
  const api = apiRequire('./src/app');
  const { cookieName, cookieOptions, browserSession, sessionToken } =
    apiRequire('./src/middleware/auth');
  const { createSession, revokeSession } = apiRequire('./src/services/auth');
  const User = apiRequire('./src/models/User');
  const accountId = await seed();
  const web = express();
  web.disable('x-powered-by');
  web.use((req, res, next) => {
    if (req.headers.host !== new URL(origin).host) return res.sendStatus(403);
    next();
  });
  web.post('/api/sample', async (req, res) => {
    if (!browserSession(req) || req.get('Origin') !== origin) return res.sendStatus(403);
    const previous = sessionToken(req);
    if (previous) await revokeSession(previous);
    const token = await createSession(accountId);
    res.cookie(cookieName, token, cookieOptions);
    res.set('Cache-Control', 'no-store').json({ user: await User.findById(accountId) });
  });
  web.use('/api', api);
  await build({
    root: frontend,
    mode: 'production',
    logLevel: 'warn',
    envDir: false,
    build: { outDir, emptyOutDir: false }
  });
  web.use(express.static(outDir));
  server = web.listen(port, host);
  await once(server, 'listening');
  console.log('Temporary local preview at', origin);
  console.log('Use fictional data. Ctrl+C stops the preview and discards its temporary database.');

  if (process.argv.includes('--check')) {
    const { chromium } = await import('playwright-core');
    const browser = await chromium.launch(
      process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }
    );
    try {
      const page = await browser.newPage();
      await page.goto(origin);
      await page.getByLabel('Email address').fill('sam@example.test');
      await page.getByLabel('Password', { exact: true }).fill('FolioDemo2026!');
      await page.getByRole('button', { name: 'Sign in' }).click();
      await page.getByText('$368.71 remaining').waitFor();
      await page.getByRole('button', { name: 'Sign out' }).click();
      await page.getByText('Explore sample account').click();
      await page.getByText('$368.71 remaining').waitFor();
      console.log('PASS: preview loaded the sample budget and ledger.');
    } finally {
      await browser.close();
      await stop();
    }
  } else {
    process.once('SIGINT', stop);
    process.once('SIGTERM', stop);
  }
} catch (error) {
  console.error('Preview startup or check failed.', error.code || error.name);
  await stop();
  process.exitCode = 1;
}
