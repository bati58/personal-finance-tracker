import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { once } from 'node:events';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';

const root = path.resolve(import.meta.dirname, '..');
const axe = createRequire(import.meta.url).resolve('axe-core/axe.min.js');
const results = path.join(root, 'test-results');
const frontend = path.join(root, 'frontend');
const backend = path.join(root, 'backend');
const apiRequire = createRequire(path.join(backend, 'package.json'));
const uiRequire = createRequire(path.join(frontend, 'package.json'));
const { build } = await import(pathToFileURL(uiRequire.resolve('vite')).href);
const express = apiRequire('express');
const { setupTestDb, teardownTestDb } = apiRequire('./tests/setupTestDb');
const servers = [];
let browser;

async function listen(app) {
  const server = app.listen(0, '127.0.0.1');
  servers.push(server);
  await once(server, 'listening');
  return `http://127.0.0.1:${server.address().port}`;
}

try {
  await mkdir(results, { recursive: true });
  process.chdir(backend);
  await setupTestDb();
  const web = express();
  web.use(express.static(path.join(results, 'web')));
  const origin = await listen(web);
  process.env.CORS_ORIGINS = origin;
  const api = await listen(apiRequire('./src/app'));
  process.env.VITE_API_URL = api;
  await build({
    root: frontend,
    mode: 'production',
    logLevel: 'warn',
    envDir: false,
    build: { outDir: path.join(results, 'web'), emptyOutDir: false }
  });

  browser = await chromium.launch({
    ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }),
    headless: true
  });
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    timezoneId: 'Africa/Addis_Ababa'
  });
  page.setDefaultTimeout(12000);
  const errors = [];
  const accessibilityIssues = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (event) => {
    if (['error', 'warning'].includes(event.type())) errors.push(event.text());
  });
  const button = (name) => page.getByRole('button', { name, exact: true });
  const field = (name) => page.getByLabel(name, { exact: true });
  const shot = async (name, width, height) => {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(results, `${name}.png`), fullPage: true });
    assert.ok(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      `Document overflow on ${name}`
    );
    if (!(await page.evaluate(() => Boolean(window.axe)))) await page.addScriptTag({ path: axe });
    const findings = await page.evaluate(async () => {
      const { violations } = await window.axe.run(document, {
        runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] }
      });
      return violations.map((rule) => [rule.id, rule.nodes[0].target, rule.nodes[0].failureSummary]);
    });
    for (const finding of findings) accessibilityIssues.push([name, ...finding]);
  };
  const email = 'tracker@example.test';
  const password = randomUUID();

  await page.goto(origin);
  await button('Sign in').waitFor();
  await shot('login', 1440, 900);
  await shot('login-tablet', 820, 1024);
  await shot('login-phone', 390, 844);
  await button('Create an account').click();
  await field('Full name').fill('Sam Rivera');
  await field('Email address').fill(email);
  await field('Password').fill(password);
  await button('Create account').click();
  await page.getByText('Add your first transaction', { exact: false }).waitFor();
  assert.equal(await page.evaluate(() => localStorage.getItem('auth_token')), null);
  await button('Add transaction').click();
  await field('Amount (USD)').fill('6.009');
  await field('Category').fill('Coffee');
  await button('Save transaction').click();
  await page.getByText(/positive amount/).waitFor();
  await field('Amount (USD)').fill('6.25');
  await field('Note (optional)').fill('Morning stop');
  await shot('editor-phone', 360, 740);
  await button('Save transaction').click();
  await button('Edit Coffee').waitFor();
  await page.locator('.summary').getByText('-$6.25', { exact: true }).waitFor();
  await button('Edit Coffee').click();
  await field('Amount (USD)').fill('7.75');
  await button('Save changes').click();
  await page.getByText('Transaction updated.').waitFor();
  await page.locator('.summary').getByText('-$7.75', { exact: true }).waitFor();
  await button('Delete Coffee').click();
  await button('Cancel').click();
  await button('Delete Coffee').click();
  await button('Delete').click();
  await page.getByText('Add your first transaction', { exact: false }).waitFor();
  await button('Set budget').click();
  await field('Amount (USD)').fill('850');
  await button('Save budget').click();
  await page.getByText('$850.00 remaining').waitFor();

  const samples = [
    ['Salary', 'credit', 2250, 'Monthly payroll'],
    ['Groceries', 'debit', 136.8, 'Fresh market'],
    ['Transport', 'debit', 62, 'Transit pass'],
    ['Dining', 'debit', 84.5, 'Lunch with family'],
    ['Utilities', 'debit', 123, 'Electricity'],
    ['Shopping', 'debit', 74.99, 'Running shoes']
  ];
  const now = new Date();
  const date = (days) => new Date(now.getTime() - days * 86400000).toISOString();
  async function insert(category, type, amount, when, note = '') {
    const response = await page.request.post(`${api}/transactions`, {
      headers: { 'X-Session': 'cookie' },
      data: { category, type, amount, date: when, note }
    });
    assert.equal(response.status(), 201);
  }
  for (let i = 1; i < 8; i++) {
    await insert('Freelance', 'credit', [0, 1650, 860, 1900, 1250, 1450, 1100, 1550][i], date(i * 7));
    await insert('Housing', 'debit', [0, 750, 350, 1250, 740, 420, 730, 580][i], date(i * 7));
  }
  for (const [category, type, amount, note] of samples)
    await insert(category, type, amount, date(0), note);

  await page.reload();
  await page.getByText('$368.71 remaining').waitFor();
  await page.locator('.recharts-surface').first().waitFor();
  await shot('overview', 1440, 940);
  await shot('overview-tablet', 820, 1024);
  await shot('overview-phone', 390, 844);
  await shot('overview-small', 320, 680);
  await field('Chart view').selectOption('net');
  await button('Previous week').click();
  await page.locator('.summary').getByText('$900.00').waitFor();
  assert.equal(await field('Chart view').inputValue(), 'net');
  await button('This week').click();
  await page.locator('.category-link').filter({ hasText: 'Groceries' }).click();
  await page.getByText('1 result', { exact: true }).waitFor();
  await button('Clear').click();
  await page.getByText('20 results').waitFor();
  await shot('history-phone', 320, 700);
  await shot('history', 1240, 860);
  await button('Next page').click();
  await page.getByText('Page 2 of 2').waitFor();
  await field('Search').fill('Fresh market');
  await button('Apply').click();
  await page.getByText('1 result', { exact: true }).waitFor();
  await button('Edit Groceries').click();
  await field('Amount (USD)').fill('136.20');
  await button('Save changes').click();
  await page.getByText('−$136.20').waitFor();
  const download = page.waitForEvent('download');
  await button('Export CSV').click();
  const file = await download;
  const { readFile } = await import('node:fs/promises');
  const csv = await readFile(await file.path(), 'utf8');
  assert.match(csv, /Fresh market.*136.20/);
  assert.doesNotMatch(csv, /Salary/);

  await button('Sign out').click();
  await field('Email address').fill(email);
  await field('Password').fill(password);
  await button('Sign in').click();
  await page.getByText('$369.31 remaining').waitFor();
  await button('Edit').click();
  await button('Remove').click();
  await button('Set budget').waitFor();
  await button('Sign out').click();
  await button('Sign in').waitFor();
  assert.deepEqual(errors, []);
  assert.deepEqual(accessibilityIssues, []);
  console.log('PASS: axe WCAG 2.1 A and AA checks on captured screens.');
  console.log(
    'PASS: account lifecycle, phone CRUD, budget, charts, filters, pagination, CSV, responsive layout and clean console.'
  );
} finally {
  await browser?.close();
  for (const server of servers) server.close();
  await teardownTestDb();
}
