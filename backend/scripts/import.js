const { MongoClient } = require('mongodb');
const { connectDb, disconnectDb, atomic } = require('../src/db');

// Only read the legacy database. PostgreSQL either accepts the entire import or rolls it back.
async function importLedger(users, transactions) {
  return atomic(async (client) => {
    const counts = { users: 0, transactions: 0 };
    for await (const user of users) {
      await client.query(
        `INSERT INTO public.users
        (id,name,email,password_hash,weekly_budget_cents,created_at,updated_at)
        VALUES ($1,$2,$3,$4,$5,coalesce($6,now()),coalesce($7,now()))`,
        [
          String(user._id),
          user.name,
          user.email,
          user.passwordHash,
          user.weeklyBudgetCents ?? null,
          user.createdAt ?? null,
          user.updatedAt ?? null
        ]
      );
      counts.users++;
    }
    for await (const row of transactions) {
      await client.query(
        `INSERT INTO public.transactions
        (id,user_id,type,amount_cents,category,note,occurred_at,created_at,updated_at)
        VALUES ($1,$2,$3,$4,$5,$6,$7,coalesce($8,now()),coalesce($9,now()))`,
        [
          String(row._id),
          String(row.userId),
          row.type,
          row.amountCents,
          row.category,
          row.note ?? '',
          row.date,
          row.createdAt ?? null,
          row.updatedAt ?? null
        ]
      );
      counts.transactions++;
    }
    return counts;
  });
}

async function run() {
  require('dotenv').config();
  if (!process.env.MONGODB_URI || !(process.env.DATABASE_URL || process.env.PGDATABASE)) {
    console.error('Supply the source MONGODB_URI and destination PostgreSQL settings.');
    process.exitCode = 1;
    return;
  }
  const source = new MongoClient(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 10000 });
  try {
    await source.connect();
    await connectDb();
    const users = source.db().collection('users').find({});
    const transactions = source.db().collection('transactions').find({});
    console.log('Imported', await importLedger(users, transactions));
  } finally {
    await source.close();
    await disconnectDb();
  }
}

if (require.main === module)
  run().catch((error) => {
    console.error(
      'Import failed. Check the source, destination and any conflicting records.',
      error.code || error.name
    );
    process.exitCode = 1;
  });
module.exports = { importLedger };
