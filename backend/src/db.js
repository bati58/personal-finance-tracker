const { Pool } = require('pg');
const QueryStream = require('pg-query-stream');
const { randomBytes } = require('node:crypto');
const { readFile, readdir } = require('node:fs/promises');
const path = require('node:path');

let db;
let embedded = false;
const newId = () => randomBytes(12).toString('hex');
const query = (sql, values = []) => db.query(sql, values);

async function atomic(work) {
  if (embedded) return db.transaction(work);
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

async function migrate() {
  const folder = path.join(__dirname, '../migrations');
  const scripts = (await readdir(folder)).filter((file) => /^\d+_.*\.sql$/.test(file)).sort();
  await atomic(async (client) => {
    if (!embedded) await client.query('SELECT pg_advisory_xact_lock(793423921)');
    await client.query('CREATE SCHEMA IF NOT EXISTS folio');
    await client.query(`CREATE TABLE IF NOT EXISTS folio.migrations (
      script text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now()
    )`);
    const { rows } = await client.query('SELECT script FROM folio.migrations');
    for (const script of scripts) {
      if (rows.some((row) => row.script === script)) continue;
      const sql = await readFile(path.join(folder, script), 'utf8');
      if (embedded) await client.exec(sql);
      else await client.query(sql);
      await client.query('INSERT INTO folio.migrations (script) VALUES ($1)', [script]);
    }
  });
}

async function connectDb(memoryDb) {
  if (db) throw new Error('Already connected');
  embedded = Boolean(memoryDb);
  db =
    memoryDb ||
    new Pool({
      connectionString: process.env.DATABASE_URL || undefined,
      connectionTimeoutMillis: 8000,
      max: 10
    });
  if (!embedded) db.on('error', (error) => console.error('PostgreSQL connection error', error.code));
  await migrate();
}

async function disconnectDb() {
  if (!db) return;
  const previous = db;
  db = undefined;
  if (embedded) await previous.close();
  else await previous.end();
}

async function isReady() {
  if (!db) return false;
  try {
    await query('SELECT 1');
    return true;
  } catch {
    return false;
  }
}

async function* streamRows(sql, values) {
  if (embedded) {
    yield* (await query(sql, values)).rows;
    return;
  }
  const client = await db.connect();
  try {
    yield* client.query(new QueryStream(sql, values));
  } finally {
    client.release();
  }
}

module.exports = { connectDb, disconnectDb, isReady, query, newId, atomic, migrate, streamRows };
