require('dotenv').config();
const { connectDb, disconnectDb, query } = require('../src/db');

async function setup() {
  if (!process.env.PGDATABASE && !process.env.DATABASE_URL) throw new Error('Missing database name');
  await connectDb();
  const { rows } = await query(`SELECT current_database() AS database,
    (SELECT count(*) FROM public.migrations) AS migrations`);
  console.log('PostgreSQL ready', rows[0]);
}

setup()
  .catch((error) => {
    console.error(
      'PostgreSQL setup failed. Check the database name, role, password and schema permissions.',
      error.code || error.name
    );
    process.exitCode = 1;
  })
  .finally(disconnectDb);
