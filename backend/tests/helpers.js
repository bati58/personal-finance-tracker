const { randomBytes } = require('node:crypto');
const { PGlite } = require('@electric-sql/pglite');
const request = require('supertest');
const { connectDb, disconnectDb, query } = require('../src/db');

async function setupTestDb() {
  process.env.NODE_ENV = 'test';
  process.env.JWT_SECRET = randomBytes(32).toString('hex');
  process.env.JWT_EXPIRES_IN = '1h';
  process.env.PGDATABASE = 'isolated_tests';
  await connectDb(new PGlite());
}

async function setupTestApp() {
  await setupTestDb();
  return require('../src/app');
}

async function clearDb() {
  await query('DELETE FROM public.transactions');
  await query('DELETE FROM public.users');
}

const credentials = { email: 'test@example.com', password: 'Password123!' };

function registerUser(app, overrides = {}) {
  return request(app)
    .post('/auth/register')
    .send({ name: 'Test User', ...credentials, ...overrides });
}

function loginUser(app, overrides = {}) {
  return request(app)
    .post('/auth/login')
    .send({ ...credentials, ...overrides });
}

module.exports = {
  setupTestDb,
  setupTestApp,
  clearDb,
  teardownTestDb: disconnectDb,
  registerUser,
  loginUser
};
