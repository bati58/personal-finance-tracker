const path = require('node:path');
const { createInterface } = require('node:readline/promises');
const { connectDb, disconnectDb } = require('../src/db');
const { loginSchema } = require('../src/validators/auth');
const { issueResetCode } = require('../src/services/auth');

require('dotenv').config({ path: path.join(__dirname, '../.env'), quiet: true });

async function run() {
  if (!process.env.PGDATABASE && !process.env.DATABASE_URL) {
    throw new Error('Missing database configuration');
  }
  const terminal = createInterface({ input: process.stdin, output: process.stdout });
  let email;
  try {
    email = loginSchema.shape.email.parse(await terminal.question('Account email: '));
  } finally {
    terminal.close();
  }
  await connectDb();
  const code = await issueResetCode(email);
  if (!code) {
    console.error('No matching account in the configured database.');
    process.exitCode = 1;
    return;
  }
  // Only the operator of this terminal should receive the one-time secret.
  process.stdout.write(`Single-use reset code (valid for 15 minutes): ${code}\n`);
}

run()
  .catch((error) => {
    console.error(
      'Could not issue a code. Check the email and database settings.',
      error.code || error.name
    );
    process.exitCode = 1;
  })
  .finally(disconnectDb);
