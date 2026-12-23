const { test, before, beforeEach, after } = require('node:test');
const { expect } = require('expect');
const request = require('supertest');
const { setupTestApp, teardownTestDb, registerUser } = require('./helpers');
const Transaction = require('../src/models/Transaction');
const { query } = require('../src/db');
const { seedLedger } = require('../scripts/seed');
const { validateConfig } = require('../src/config');

let app;
let owner;
let other;
let userId;
const sample = { type: 'debit', amount: '20.29', category: 'Dining', date: '2026-03-08T11:00:00.000Z' };

before(async () => {
  app = await setupTestApp();
  const first = await registerUser(app);
  const second = await registerUser(app, { email: 'other@example.com' });
  owner = { Authorization: `Bearer ${first.body.token}` };
  other = { Authorization: `Bearer ${second.body.token}` };
  userId = first.body.user.id;
});
after(teardownTestDb);
beforeEach(async () => {
  await query('DELETE FROM public.transactions WHERE user_id=$1', [userId]);
});

test('startup rejects missing signing secrets', () => {
  const secret = process.env.JWT_SECRET;
  try {
    delete process.env.JWT_SECRET;
    expect(validateConfig).toThrow('JWT_SECRET');
  } finally {
    process.env.JWT_SECRET = secret;
  }
});

test('ETB sample data requires a target and preserves existing entries, edits and budgets', async () => {
  await expect(seedLedger('')).rejects.toThrow('Select an existing account');
  await expect(seedLedger('missing@example.test')).rejects.toThrow('Account not found');
  const email = 'test@example.com';
  expect(await seedLedger(email)).toMatchObject({ inserted: 120, budget_added: true });
  const result = await request(app).get('/transactions').set(owner).expect(200);
  expect(result.body).toHaveLength(120);
  expect(new Set(result.body.map((entry) => entry.date.slice(0, 10))).size).toBeGreaterThan(60);
  const groceries = result.body.find((row) => row.note === 'Fresh market');
  expect(groceries.amount).toBe(1368);
  expect((await request(app).get('/auth/me').set(owner)).body.user.weeklyBudget).toBe(8500);
  await request(app).put('/auth/budget').set(owner).send({ amount: 1200 }).expect(200);
  await request(app).put(`/transactions/${groceries.id}`).set(owner).send({ amount: 18.42 }).expect(200);
  await request(app).post('/transactions').set(owner).send(sample).expect(201);
  expect(await seedLedger(email)).toMatchObject({ inserted: 0, budget_added: false });
  expect((await request(app).get('/auth/me').set(owner)).body.user.weeklyBudget).toBe(1200);
  expect((await request(app).get(`/transactions/${groceries.id}`).set(owner)).body.amount).toBe(18.42);
  await request(app).get('/transactions').set(owner).expect('X-Total-Count', '121');
  await request(app).get('/transactions').set(other).expect('X-Total-Count', '0');
  await request(app).put('/auth/budget').set(owner).send({ amount: null }).expect(200);
});

test('invalid amounts, ids, filters and dates fail without writes', async () => {
  for (const amount of [true, null, [], 0, -1, 1.005, '0.001', '1e3', 1e15]) {
    await request(app)
      .post('/transactions')
      .set(owner)
      .send({ ...sample, amount })
      .expect(400);
  }
  for (const patch of [
    { date: '2026-02-30' },
    { category: ' ' },
    { note: 'a'.repeat(181) },
    { userId }
  ]) {
    await request(app)
      .post('/transactions')
      .set(owner)
      .send({ ...sample, ...patch })
      .expect(400);
  }
  for (const query of [
    'limit=0',
    'limit=1.5',
    'offset=-1',
    'type=foo',
    'q=a&q=b',
    'exclude_category=',
    'exclude_category=a&exclude_category=b&exclude_category=c&exclude_category=d&exclude_category=e&exclude_category=f',
    'start_date=2026-01-02&end_date=2026-01-01'
  ]) {
    await request(app).get(`/transactions?${query}`).set(owner).expect(400);
  }
  await request(app).get('/transactions/no-id').set(owner).expect(400);
  await request(app).get('/report/weekly?timezone=bad').set(owner).expect(400);
  expect((await query('SELECT id FROM public.transactions')).rows).toHaveLength(0);
});

test('schema enforces integer cents and creates the ordered history index', async () => {
  await expect(Transaction.create(userId, { ...sample, amount: 1.5 })).rejects.toBeDefined();
  await expect(Transaction.create(userId, { ...sample, amount: 0 })).rejects.toMatchObject({
    code: '23514'
  });
  const indexes = await query(
    "SELECT indexdef FROM pg_indexes WHERE schemaname='public' AND indexname='transactions_history'"
  );
  expect(indexes.rows[0].indexdef).toContain('user_id, occurred_at DESC, id DESC');
});

test('equal times sort by creation order across pages and exports', async () => {
  await query(
    `INSERT INTO public.transactions (id, user_id, type, amount_cents, category, occurred_at, created_at)
     VALUES (repeat('f',24), $1, 'debit', 200, 'First', $2, '2026-03-08T11:00:01Z'),
            (repeat('a',24), $1, 'debit', 200, 'Second', $2, '2026-03-08T11:00:02Z')`,
    [userId, sample.date]
  );
  const history = (query) => request(app).get(`/transactions?${query}`).set(owner).expect(200);
  expect((await history('limit=1')).body[0].category).toBe('Second');
  expect((await history('limit=1&offset=1')).body[0].category).toBe('First');
  expect((await history('sort=oldest')).body[0].category).toBe('First');
  const file = await request(app).get('/transactions/export.csv').set(owner).expect(200);
  expect(file.text.split('\r\n')[1]).toContain('Second');
});

test('paging, search, sorting and CSV reach beyond the first page, scoped to one user', async () => {
  for (const amount of ['20.29', '0.01', '35']) {
    const { body } = await request(app)
      .post('/transactions')
      .set(owner)
      .send({ ...sample, amount, note: '=Cafe, "A"[2]' })
      .expect(201);
    expect(body.amount).toBe(Number(amount));
  }
  const page = await request(app)
    .get('/transactions?limit=1&offset=1&sort=highest&q=%5B2%5D')
    .set(owner)
    .expect(200)
    .expect('X-Total-Count', '3');
  expect(page.body[0].amount).toBe(20.29);
  const id = page.body[0].id;
  await request(app).get(`/transactions/${id}`).set(other).expect(404);
  await request(app).put(`/transactions/${id}`).set(other).send({ amount: 1 }).expect(404);
  await request(app).delete(`/transactions/${id}`).set(other).expect(404);
  await request(app).put(`/transactions/${id}`).set(owner).send({}).expect(400);
  await request(app).get('/transactions?end_date=2026-03-08').set(owner).expect('X-Total-Count', '3');
  const file = await request(app)
    .get('/transactions/export.csv?category=Dining&limit=1')
    .set(owner)
    .expect(200);
  expect(file.text.trim().split('\r\n')).toHaveLength(4);
  expect(file.text).toContain('Amount (ETB)');
  expect(file.text).toContain(`"'=Cafe, ""A""[2]"`);
  expect((await request(app).get('/transactions/export.csv').set(other)).text).not.toContain('Dining');
  expect((await request(app).get('/transactions/export.csv?type=credit').set(owner)).text).not.toContain(
    'Dining'
  );
});

test('weekly report honors DST, Monday boundaries, cent totals, empty weeks and ownership', async () => {
  await request(app)
    .post('/transactions')
    .set(owner)
    .send({ ...sample, amount: 55.3 })
    .expect(201);
  const credit = { ...sample, amount: 120, type: 'credit', date: '2026-03-09T03:59:59.999Z' };
  await request(app).post('/transactions').set(owner).send(credit).expect(201);
  await request(app)
    .post('/transactions')
    .set(owner)
    .send({ ...credit, date: '2026-03-09T04:00:00Z' })
    .expect(201);
  const url = '/report/weekly?date=2026-03-08&timezone=America%2FNew_York';
  const response = await request(app).get(`${url}&detail=true`).set(owner).expect(200);
  expect(response.body.weeks).toHaveLength(8);
  expect(response.body.weeks.at(-1)).toEqual({
    week_start: '2026-03-02',
    total_credit: 120,
    total_debit: 55.3,
    net_flow: 64.7
  });
  expect(response.body.categories).toEqual([{ category: 'Dining', amount: 55.3 }]);
  const empty = await request(app).get(url).set(other).expect(200);
  expect(empty.body).toHaveLength(8);
  expect(empty.body.every((week) => week.net_flow === 0)).toBe(true);
});

test('breakdown includes every expense even when more than five categories are present', async () => {
  for (let i = 1; i <= 7; i++) {
    await request(app)
      .post('/transactions')
      .set(owner)
      .send({ ...sample, amount: i, category: `Item ${i}` })
      .expect(201);
  }
  const { body } = await request(app)
    .get('/report/weekly?date=2026-03-08&detail=true')
    .set(owner)
    .expect(200);
  expect(body.categories).toHaveLength(6);
  expect(body.categories.at(-1)).toEqual({ category: null, amount: 3 });
  expect(body.weeks.at(-1).total_debit).toBe(28);
  const filters = new URLSearchParams({ type: 'debit', sort: 'lowest' });
  for (const { category } of body.categories.slice(0, 5)) filters.append('exclude_category', category);
  const remaining = await request(app)
    .get(`/transactions?${filters}`)
    .set(owner)
    .expect(200)
    .expect('X-Total-Count', '2');
  expect(remaining.body.map((row) => row.category)).toEqual(['Item 1', 'Item 2']);
  const file = await request(app).get(`/transactions/export.csv?${filters}`).set(owner).expect(200);
  expect(file.text.trim().split('\r\n')).toHaveLength(3);
  expect(file.text).not.toContain('Item 3');
});

test('profile edits are authenticated and scoped to the signed-in account name', async () => {
  const original = (await request(app).get('/auth/me').set(other)).body.user;
  const update = (data) => request(app).patch('/auth/profile').set(owner).send(data);
  await request(app).patch('/auth/profile').send({ name: 'Alex' }).expect(401);
  await update({ name: '  ' }).expect(400);
  await update({ name: 'Alex', email: original.email }).expect(400);
  await update({ name: 'Alex', id: original.id }).expect(400);
  const { body } = await update({ name: '  ሳም Alex  ' }).expect(200);
  expect(body.user.name).toBe('ሳም Alex');
  expect(body.user.id).toBe(userId);
  expect(body.user.password_hash).toBeUndefined();
  expect((await request(app).get('/auth/me').set(owner)).body.user).toEqual(body.user);
  expect((await request(app).get('/auth/me').set(other)).body.user).toEqual(original);
});

test('budget updates persist for the owner only and can be cleared', async () => {
  await request(app).put('/auth/budget').set(owner).send({ amount: 0 }).expect(400);
  await request(app).put('/auth/budget').set(owner).send({ amount: 300.25 }).expect(200);
  expect((await request(app).get('/auth/me').set(owner)).body.user.weeklyBudget).toBe(300.25);
  expect((await request(app).get('/auth/me').set(other)).body.user.weeklyBudget).toBeNull();
  await request(app).put('/auth/budget').set(owner).send({ amount: null }).expect(200);
});

test('browser sessions require a custom header, expire on logout and never return a JWT', async () => {
  const client = request.agent(app);
  const header = { 'X-Session': 'cookie' };
  const data = { name: 'ሰላም', email: '  USER@example.org ', password: 'temporary-example' };
  const result = await client.post('/auth/register').set(header).send(data).expect(201);
  expect(result.body.token).toBeUndefined();
  expect(result.body.user.passwordHash).toBeUndefined();
  expect(result.body.user.email).toBe('user@example.org');
  const cookie = result.headers['set-cookie'][0];
  expect(cookie).toMatch(/HttpOnly.*SameSite=Lax/);
  await client.get('/auth/me').expect(401);
  await client.get('/auth/me').set(header).expect(200);
  await client.post('/auth/logout').set(header).set('Origin', 'https://untrusted.example').expect(403);
  await client.post('/auth/logout').set(header).expect(204);
  await request(app).get('/auth/me').set(header).set('Cookie', cookie.split(';')[0]).expect(401);
  await client.post('/auth/register').send(data).expect(409);
  await client
    .post('/auth/register')
    .send({ ...data, password: 'é'.repeat(37) })
    .expect(400);
});

test('expired cookies are rejected even before expired sessions are cleaned up', async () => {
  const client = request.agent(app);
  const header = { 'X-Session': 'cookie' };
  await client
    .post('/auth/login')
    .set(header)
    .send({ email: 'test@example.com', password: 'Password123!' })
    .expect(200);
  await query('UPDATE public.sessions SET expires_at=to_timestamp(0) WHERE user_id=$1', [userId]);
  await client.get('/transactions').set(header).expect(401);
});

test('errors are bounded, generic and authentication attempts are limited', async () => {
  const result = await request(app).post('/auth/login').type('json').send('{"private":').expect(400);
  expect(result.text).not.toContain('private');
  expect(result.headers['cache-control']).toBe('no-store');
  expect(result.headers['x-powered-by']).toBeUndefined();
  await request(app).get('/transactions').set('Authorization', 'Bearer invalid').expect(401);
  await request(app)
    .post('/auth/login')
    .send({ password: 'x'.repeat(17000) })
    .expect(413);
  let status;
  for (let i = 0; i < 16; i++) status = (await request(app).post('/auth/login').send({})).status;
  expect(status).toBe(429);
});
