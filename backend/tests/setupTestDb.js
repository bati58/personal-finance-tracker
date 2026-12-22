const { PGlite } = require('@electric-sql/pglite');
const { connectDb, disconnectDb, query } = require('../src/db');

async function setupTestDb() {
  process.env.NODE_ENV = 'test';
  process.env.JWT_SECRET = require('node:crypto').randomBytes(32).toString('hex');
  process.env.JWT_EXPIRES_IN = '1h';
  process.env.PGDATABASE = 'isolated_tests';
  await connectDb(new PGlite());
}

async function clearDb() {
  await query('DELETE FROM public.transactions');
  await query('DELETE FROM public.users');
}

module.exports = { setupTestDb, clearDb, teardownTestDb: disconnectDb };
