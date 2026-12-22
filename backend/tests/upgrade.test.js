const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const request = require('supertest');
const { setupTestDb, teardownTestDb } = require('./helpers');
const { query, migrate, newId } = require('../src/db');
const { importLedger } = require('../scripts/import');
const Transaction = require('../src/models/Transaction');

test('legacy import is atomic, startup preserves rows and production cookies are secure', async () => {
  await setupTestDb();
  const origin = 'https://tracker.example.test';
  Object.assign(process.env, {
    NODE_ENV: 'production',
    CORS_ORIGINS: origin,
    TRUSTED_PROXIES: '127.0.0.1'
  });
  try {
    const { validateConfig } = require('../src/config');
    validateConfig();
    const tables = await query(
      "SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename"
    );
    assert.deepEqual(
      tables.rows.map((row) => row.tablename),
      ['migrations', 'sessions', 'transactions', 'users']
    );
    assert.equal(
      (await query("SELECT to_regnamespace('folio') AS old_schema")).rows[0].old_schema,
      null
    );
    const user = {
      _id: newId(),
      name: 'Legacy User',
      email: 'old@example.test',
      passwordHash: await require('bcryptjs').hash('legacy-test-only', 10),
      weeklyBudgetCents: 5000
    };
    const existing = {
      _id: newId(),
      userId: user._id,
      type: 'debit',
      amountCents: 1309,
      category: 'Transport',
      date: new Date('2025-07-02T22:05:09.000Z')
    };
    await assert.rejects(importLedger([user], [{ ...existing, userId: newId() }]), { code: '23503' });
    assert.equal((await query('SELECT id FROM public.users')).rows.length, 0);
    await importLedger([user], [existing]);
    await assert.rejects(importLedger([user], [existing]), { code: '23505' });
    await query('CREATE INDEX existing_custom_index ON public.transactions(category)');
    await migrate();
    const result = await Transaction.get(user._id, existing._id);
    assert.equal(result.amount, 13.09);
    assert.equal(result.note, '');
    assert.equal(result.date.toISOString(), existing.date.toISOString());
    assert.equal(
      (
        await query(
          "SELECT * FROM pg_indexes WHERE schemaname='public' AND indexname IN ('existing_custom_index','transactions_history')"
        )
      ).rows.length,
      2
    );
    const app = require('../src/app');
    await request(app).get('/health').expect(200);
    const login = await request(app)
      .post('/auth/login')
      .send({ email: user.email, password: 'legacy-test-only' })
      .expect(200);
    assert.equal(login.body.user.weeklyBudget, 50);
    const response = await request(app)
      .post('/auth/register')
      .set('Origin', origin)
      .set('X-Session', 'cookie')
      .send({
        name: 'Test User',
        email: 'account@example.test',
        password: randomBytes(24).toString('hex')
      })
      .expect('Access-Control-Allow-Origin', origin)
      .expect(201);
    const cookie = response.headers['set-cookie'][0];
    assert.match(cookie, /^__Host-folio=/);
    assert.match(cookie, /Path=\/.*HttpOnly.*Secure.*SameSite=Lax/);
    assert.equal(response.body.token, undefined);
    await teardownTestDb();
    await request(app).get('/health').expect(503);
  } finally {
    await teardownTestDb();
  }
});
