const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { setupTestDb, teardownTestDb } = require('./setupTestDb');
const { query } = require('../src/db');
const { createSession, issueResetCode } = require('../src/services/auth');
const { registerUser } = require('./helpers');

const header = { 'X-Session': 'cookie' };
const email = 'password-test@example.test';
const currentPassword = 'Password123!';
const newPassword = 'different-password!';
const identity = { email, password: currentPassword };
let app;

before(async () => {
  await setupTestDb();
  app = require('../src/app');
});
after(teardownTestDb);

test('change requires current password, preserves the ledger and revokes all earlier sessions', async () => {
  const owner = await registerUser(app, identity);
  const other = await registerUser(app, { email: 'second@example.test' });
  const bearer = { Authorization: `Bearer ${owner.body.token}` };
  const browser = request.agent(app);
  await browser.post('/auth/login').set(header).send(identity).expect(200);
  await browser.put('/auth/budget').set(header).send({ amount: 225 }).expect(200);
  const code = await issueResetCode(email);
  const change = (body) => browser.put('/auth/password').set(header).send(body);
  await request(app).put('/auth/password').send({ currentPassword, newPassword }).expect(401);
  await change({ currentPassword: 'incorrect', newPassword }).expect(400);
  await change({ currentPassword, newPassword: currentPassword }).expect(400);
  await change({ currentPassword, newPassword: 'ሀ'.repeat(25) }).expect(400);
  await browser.get('/auth/me').set(header).expect(200);
  await change({ currentPassword, newPassword }).expect(204);
  await browser.get('/auth/me').set(header).expect(401);
  await request(app).get('/auth/me').set(bearer).expect(401);
  await request(app).get('/auth/me').set('Authorization', `Bearer ${other.body.token}`).expect(200);
  assert.equal(await createSession(owner.body.user.id, 0), null);
  assert.equal((await query('SELECT * FROM public.sessions')).rows.length, 0);
  assert.equal(
    (await query('SELECT reset_digest FROM public.users WHERE email=$1', [email])).rows[0].reset_digest,
    null
  );
  assert.ok(code);
  await request(app).post('/auth/login').send(identity).expect(401);
  const login = await request(app)
    .post('/auth/login')
    .send({ email, password: newPassword })
    .expect(200);
  assert.equal(login.body.user.weeklyBudget, 225);
  assert.equal(login.body.user.auth_version, undefined);
  await request(app).get('/auth/me').set('Authorization', `Bearer ${login.body.token}`).expect(200);
});
