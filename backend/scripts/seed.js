const path = require('node:path');
const { readFile } = require('node:fs/promises');
const { connectDb, disconnectDb, atomic } = require('../src/db');

async function seedLedger(email) {
  if (!email?.trim()) throw new Error('Select an existing account with --email=you@example.com');
  const sql = await readFile(path.join(__dirname, '../seeds/sample.sql'), 'utf8');
  return atomic(async (client) => {
    await client.query("SELECT set_config('folio.seed_email', $1, true)", [email]);
    const { rows } = await client.query(sql);
    if (!rows[0].found) throw new Error('Account not found. Register the account first.');
    return rows[0];
  });
}

async function run() {
  require('dotenv').config({ path: path.join(__dirname, '../.env') });
  const email = process.argv
    .slice(2)
    .find((arg) => arg.startsWith('--email='))
    ?.slice(8);
  if (!email?.trim()) throw new Error('Select an existing account with --email=you@example.com');
  if (!process.env.PGDATABASE && !process.env.DATABASE_URL)
    throw new Error('Configure PostgreSQL first.');
  await connectDb();
  const result = await seedLedger(email);
  console.log(
    `Added ${result.inserted} sample transactions. ${result.budget_added ? 'Weekly budget set to ETB 8,500.00.' : 'Budget unchanged.'}`
  );
}

if (require.main === module) {
  run()
    .catch((error) => {
      console.error(
        error.code ? `Seed failed (${error.code}). Check your PostgreSQL settings.` : error.message
      );
      process.exitCode = 1;
    })
    .finally(disconnectDb);
}

module.exports = { seedLedger };
