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
const outDir = path.join(
  frontend,
  'node_modules/.cache',
  process.argv.includes('--check') ? 'folio-demo-check' : 'folio-demo'
);
const randomKey = () => randomBytes(32).toString('hex');

async function seed() {
  const { register } = apiRequire('./src/services/auth');
  const { seedLedger } = apiRequire('./scripts/seed');
  const account = await register({
    name: 'Sam Rivera',
    email: 'sam@example.test',
    // Public fixture for the isolated, disposable demo only.
    password: 'FolioDemo2026!'
  });
  await seedLedger(account.email);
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
  web.post('/api/auth/register', (_req, res) => {
    res.status(403).json({
      error: {
        code: 'PREVIEW_ONLY',
        message: 'Create your account in the personal tracker at http://localhost:5173.'
      }
    });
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
      const register = page.getByRole('link', { name: 'Create an account in the personal tracker' });
      if ((await register.getAttribute('href')) !== 'http://localhost:5173/#register') {
        throw new Error('Missing persistent registration link');
      }
      const blocked = await page.request.post(`${origin}/api/auth/register`, { data: {} });
      if (blocked.status() !== 403) throw new Error('Temporary registration must be disabled');
      await page.getByLabel('Email address').fill('sam@example.test');
      await page.getByLabel('Password', { exact: true }).fill('FolioDemo2026!');
      await page.getByRole('button', { name: 'Sign in' }).click();
      await page.getByText('ETB 3,687.10 remaining').waitFor();
      await page.getByRole('button', { name: /Profile menu for/ }).click();
      await page.getByRole('menuitem', { name: 'Log out' }).click();
      await page.getByText('Explore sample account').click();
      await page.getByText('ETB 3,687.10 remaining').waitFor();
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
