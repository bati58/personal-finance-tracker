const { test, before: beforeAll, after: afterAll, afterEach } = require('node:test');
const { expect } = require('expect');
const request = require('supertest');
const { setupTestDb, clearDb, teardownTestDb } = require('./setupTestDb');
const { registerUser, loginUser } = require('./helpers');
const { issueResetCode } = require('../src/services/auth');
const { query } = require('../src/db');

let app;

beforeAll(async () => {
  await setupTestDb();
  app = require('../src/app');
});

afterEach(async () => {
  await clearDb();
});

afterAll(async () => {
  await teardownTestDb();
});

test('reset codes are private, account-specific, expiring and single use', async () => {
  const email = 'recover@example.test';
  const user = await registerUser(app, { email });
  const reset = (code, address = email) =>
    request(app)
      .post('/auth/reset-password')
      .send({ email: address, code, newPassword: 'new-secret-123' });
  const expired = await issueResetCode(email);
  const result = await query('SELECT reset_digest FROM public.users WHERE email=$1', [email]);
  expect(result.rows[0].reset_digest).not.toBe(expired);
  await query("UPDATE public.users SET reset_expires_at=now() - interval '1 second' WHERE email=$1", [
    email
  ]);
  await reset(expired).expect(400);
  const first = await issueResetCode(email);
  const active = await issueResetCode(email);
  const retired = await reset(first).expect(400);
  const missing = await reset(active, 'unknown@example.test').expect(400);
  expect(retired.body).toEqual(missing.body);
  const auth = { Authorization: `Bearer ${user.body.token}` };
  await request(app).get('/auth/me').set(auth).expect(200);
  const attempts = await Promise.all([reset(active), reset(active)]);
  expect(attempts.map((response) => response.status).sort()).toEqual([204, 400]);
  await request(app).get('/auth/me').set(auth).expect(401);
  await reset(active).expect(400);
  expect((await loginUser(app, { email, password: 'new-secret-123' })).status).toBe(200);
});

test('registers a new user', async () => {
  const response = await registerUser(app);
  expect(response.status).toBe(201);
  expect(response.body.user).toBeDefined();
  expect(response.body.user.email).toBe('test@example.com');
  expect(response.body.token).toBeDefined();
});

test('logs in an existing user', async () => {
  await registerUser(app);
  const response = await loginUser(app);
  expect(response.status).toBe(200);
  expect(response.body.token).toBeDefined();
});

test('returns current user from /auth/me with token', async () => {
  await registerUser(app);
  const loginResponse = await loginUser(app);
  const token = loginResponse.body.token;

  const response = await request(app).get('/auth/me').set('Authorization', `Bearer ${token}`);

  expect(response.status).toBe(200);
  expect(response.body.user).toBeDefined();
  expect(response.body.user.email).toBe('test@example.com');
});
