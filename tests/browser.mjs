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
    colorScheme: 'light',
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
  const profileMenu = page.getByRole('button', { name: /Profile menu for/ });
  const accountItem = (name) => page.getByRole('menuitem', { name, exact: true });
  const accountAction = async (name) => {
    await profileMenu.click();
    await accountItem(name).click();
  };
  const field = (name) => page.getByLabel(name, { exact: true });
  const shot = async (name, width, height) => {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(250);
    if (process.argv.includes('--screenshots') && ['overview-dark', 'login-dark'].includes(name)) {
      await page.locator('.toast').waitFor({ state: 'hidden' });
      await page.screenshot({ path: path.join(root, 'docs', `${name}.png`), fullPage: true });
    }
    const layout = await page.evaluate(() => {
      const viewport = window.innerWidth;
      const overflow = document.documentElement.scrollWidth - viewport;
      if (overflow <= 0) return null;
      const nodes = [...document.querySelectorAll('body *')]
        .filter((el) => !el.closest('.sr-only') && el.getBoundingClientRect().right > viewport + 1)
        .slice(0, 6)
        .map((el) => [el.nodeName, el.getAttribute('class'), el.getBoundingClientRect().right]);
      return { overflow, nodes };
    });
    assert.ok(!layout, `Document overflow on ${name}: ${JSON.stringify(layout)}`);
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
  await button('Switch to dark mode').click();
  await page.reload();
  await button('Switch to light mode').waitFor();
  assert.equal(await page.locator('html').getAttribute('data-theme'), 'dark');
  await shot('login-dark', 1440, 900);
  await button('Switch to light mode').click();
  await shot('login-tablet', 820, 1024);
  await shot('login-phone', 390, 844);
  await button('Create an account').click();
  await field('Full name').fill('Sam Rivera');
  await field('Email address').fill(email);
  await field('Password').fill(password);
  await button('Create account').click();
  await page.getByText('Add your first transaction', { exact: false }).waitFor();
  await page.locator('.metric.net .comparison').getByText('Unchanged').waitFor();
  await shot('empty', 390, 844);
  assert.equal(await page.evaluate(() => localStorage.getItem('auth_token')), null);
  await button('Add transaction').click();
  await field('Amount (ETB)').fill('6.009');
  await field('Category').fill('Coffee');
  await button('Save transaction').click();
  await page.getByText(/positive amount/).waitFor();
  await field('Amount (ETB)').fill('6.25');
  await field('Note (optional)').fill('Morning stop');
  await shot('editor-phone', 360, 740);
  await button('Save transaction').click();
  await button('Edit Coffee').waitFor();
  await page.locator('.summary').getByText('-ETB 6.25', { exact: true }).waitFor();
  await button('Edit Coffee').click();
  await field('Amount (ETB)').fill('7.75');
  await button('Save changes').click();
  await page.getByText('Transaction updated.').waitFor();
  await page.locator('.summary').getByText('-ETB 7.75', { exact: true }).waitFor();
  await button('Delete Coffee').click();
  await button('Cancel').click();
  await button('Delete Coffee').click();
  await button('Delete').click();
  await page.getByText('Add your first transaction', { exact: false }).waitFor();
  await button('Set budget').click();
  await field('Amount (ETB)').fill('8500');
  await button('Save budget').click();
  await page.getByText('ETB 8,500.00 remaining').waitFor();

  const { seedLedger } = apiRequire('./scripts/seed');
  assert.equal((await seedLedger(email)).inserted, 120);
  assert.equal((await seedLedger(email)).inserted, 0);

  await page.reload();
  await page.getByText('ETB 3,687.10 remaining').waitFor();
  await page.locator('.ring').getByText(/57%/).waitFor();
  await page.locator('.earnings .comparison').getByText('36.4% more').waitFor();
  await page.locator('.outgoing .comparison').getByText('35.8% less').waitFor();
  await page.locator('.recharts-surface').first().waitFor();
  await shot('overview', 1440, 940);
  const mainNav = page.getByRole('navigation', { name: 'Main' });
  const overview = mainNav.getByRole('link', { name: 'Overview' });
  const transactions = mainNav.getByRole('link', { name: 'Transactions' });
  assert.equal(await overview.getAttribute('aria-current'), 'page');
  await profileMenu.press('ArrowDown');
  await accountItem('Profile').waitFor();
  assert.equal(await accountItem('Profile').evaluate((el) => el === document.activeElement), true);
  await page.keyboard.press('ArrowDown');
  assert.equal(await accountItem('Settings').evaluate((el) => el === document.activeElement), true);
  await page.keyboard.press('Escape');
  await page.getByRole('menu').waitFor({ state: 'hidden' });
  assert.equal(await profileMenu.evaluate((el) => el === document.activeElement), true);
  await profileMenu.click();
  await shot('profile-menu', 1440, 940);
  await transactions.click();
  await page.getByRole('menu').waitFor({ state: 'hidden' });
  await page.getByText('120 results').waitFor();
  assert.equal(await transactions.getAttribute('aria-current'), 'page');
  await overview.click();
  await page.getByText('ETB 3,687.10 remaining').waitFor();
  await accountAction('Profile');
  const dialog = page.getByRole('dialog');
  assert.equal(await dialog.getByLabel('Email address').inputValue(), email);
  await shot('profile', 1440, 940);
  await field('Full name').fill('Sam Taylor');
  await button('Save changes').click();
  await page.getByRole('button', { name: 'Profile menu for Sam Taylor' }).waitFor();
  await page.reload();
  await page.getByRole('button', { name: 'Profile menu for Sam Taylor' }).waitFor();
  await accountAction('Profile');
  await field('Full name').fill('Sam Rivera');
  await button('Save changes').click();
  await page.getByRole('button', { name: 'Profile menu for Sam Rivera' }).waitFor();
  await accountAction('Settings');
  await button('System').click();
  assert.equal(await page.evaluate(() => localStorage.getItem('folio.theme')), null);
  await button('Dark').click();
  assert.equal(await page.locator('html').getAttribute('data-theme'), 'dark');
  await shot('settings-dark', 1440, 940);
  await button('Light').click();
  await dialog.getByRole('button', { name: /Weekly budget/ }).click();
  assert.equal(await field('Amount (ETB)').inputValue(), '8500');
  await button('Cancel').click();
  await button('Switch to dark mode').click();
  await shot('overview-dark', 1440, 940);
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  assert.ok(
    await page.evaluate(
      () => window.scrollY > 0 && document.querySelector('.topbar').getBoundingClientRect().top === 0
    )
  );
  await page.evaluate(() => window.scrollTo(0, 0));
  await shot('overview-phone-dark', 375, 812);
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  assert.equal(await page.locator('.topbar').evaluate((el) => el.getBoundingClientRect().top), 0);
  await page.evaluate(() => window.scrollTo(0, 0));
  await button('Switch to light mode').click();
  await shot('overview-tablet', 820, 1024);
  await shot('overview-phone', 390, 844);
  await shot('overview-small', 320, 680);
  await profileMenu.click();
  await shot('profile-menu-phone', 320, 680);
  await accountItem('Settings').click();
  await shot('settings-phone', 320, 680);
  await button('Close').click();
  await field('Chart view').selectOption('net');
  await button('Previous week').click();
  await page.locator('.summary').getByText('ETB 9,000.00').waitFor();
  assert.equal(await field('Chart view').inputValue(), 'net');
  await button('Previous week').click();
  await page.locator('.summary .earnings strong').getByText('ETB 13,994.00').waitFor();
  await button('Previous week').click();
  await page.getByText(/over budget$/).waitFor();
  await shot('over-budget', 768, 1024);
  await button('This week').click();
  await page.locator('.category-link').filter({ hasText: 'Groceries' }).click();
  await page.getByText('1 result', { exact: true }).waitFor();
  await button('Clear').click();
  await page.getByText('120 results').waitFor();
  await shot('history-phone', 320, 700);
  await shot('history', 1240, 860);
  await button('Switch to dark mode').click();
  await shot('history-dark', 1240, 860);
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  assert.equal(await page.locator('.topbar').evaluate((el) => el.getBoundingClientRect().top), 0);
  await page.evaluate(() => window.scrollTo(0, 0));
  await button('Switch to light mode').click();
  await button('Next page').click();
  await page.getByText('Page 2 of 8').waitFor();
  await accountAction('Settings');
  await button('Close').click();
  assert.equal(await page.getByText('Page 2 of 8').isVisible(), true);
  assert.equal(await transactions.getAttribute('aria-current'), 'page');
  await field('Search').fill('Fresh market');
  await button('Apply').click();
  await page.getByText('1 result', { exact: true }).waitFor();
  await button('Edit Groceries').click();
  await field('Amount (ETB)').fill('1367.40');
  await button('Save changes').click();
  await page.getByText('−ETB 1,367.40').waitFor();
  const download = page.waitForEvent('download');
  await button('Export CSV').click();
  const file = await download;
  const { readFile } = await import('node:fs/promises');
  const csv = await readFile(await file.path(), 'utf8');
  assert.match(csv, /Amount \(ETB\)/);
  assert.match(csv, /Fresh market.*1367\.40/);
  assert.doesNotMatch(csv, /Salary/);

  await accountAction('Log out');
  await field('Email address').fill(email);
  await field('Password').fill(password);
  await button('Sign in').click();
  await page.getByText('ETB 3,687.70 remaining').waitFor();
  await button('Edit').click();
  await button('Remove').click();
  await button('Set budget').waitFor();
  await button('Switch to dark mode').click();
  await accountAction('Settings');
  await button('Change password').click();
  const submitPassword = (name) => dialog.getByRole('button', { name, exact: true }).click();
  const changed = randomUUID();
  const reset = randomUUID();
  await field('Current password').fill(password);
  await field('New password').fill(changed);
  await field('Confirm new password').fill('mismatch');
  await submitPassword('Change password');
  await page.getByText('Passwords do not match.').waitFor();
  await shot('change-password', 390, 844);
  await field('Confirm new password').fill(changed);
  await submitPassword('Change password');
  await page.getByText('Password updated. Sign in with your new password.').waitFor();
  await field('Email address').fill(email);
  await field('Password').fill(changed);
  await button('Sign in').click();
  await button('Set budget').waitFor();
  await accountAction('Log out');
  await button('Sign in').waitFor();
  await field('Email address').fill(email);
  await button('Forgot password?').click();
  assert.equal(await dialog.getByLabel('Email address').inputValue(), email);
  await dialog.getByText('How do I get a reset code?').click();
  await shot('reset-password', 360, 780);
  const { issueResetCode } = apiRequire('./src/services/auth');
  const code = await issueResetCode(email);
  await field('Reset code').fill(code);
  await field('New password').fill(reset);
  await field('Confirm new password').fill(reset);
  await submitPassword('Reset password');
  await page.getByText('Password updated. Sign in with your new password.').waitFor();
  await field('Email address').fill(email);
  await field('Password').fill(reset);
  await button('Sign in').click();
  await button('Set budget').waitFor();
  await accountAction('Log out');
  await button('Sign in').waitFor();
  assert.deepEqual(errors, []);
  assert.deepEqual(accessibilityIssues, []);
  console.log('PASS: main navigation, keyboard menu, profile persistence, settings and logout.');
  console.log('PASS: sticky navigation, saved theme, password change, recovery and fresh login.');
  console.log('PASS: axe WCAG 2.1 A and AA checks on all tested screens.');
  console.log(
    'PASS: account lifecycle, phone CRUD, budget, charts, filters, pagination, CSV, responsive layout and clean console.'
  );
} finally {
  await browser?.close();
  for (const server of servers) server.close();
  await teardownTestDb();
}
