const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { connectDb, disconnectDb } = require('../src/db');

let mongoServer;

async function setupTestDb() {
  process.env.NODE_ENV = 'test';
  process.env.JWT_SECRET = require('node:crypto').randomBytes(32).toString('hex');
  process.env.JWT_EXPIRES_IN = '1h';

  mongoServer = await MongoMemoryServer.create({
    binary: { version: process.env.MONGOMS_VERSION || '7.0.24' }
  });
  process.env.MONGODB_URI = mongoServer.getUri();

  await connectDb(process.env.MONGODB_URI);
}

async function clearDb() {
  if (!mongoServer || mongoose.connection.readyState !== 1) return;
  const collections = await mongoose.connection.db.collections();
  for (const collection of collections) {
    await collection.deleteMany({});
  }
}

async function teardownTestDb() {
  await disconnectDb();
  if (mongoServer) {
    await mongoServer.stop();
  }
}

module.exports = { setupTestDb, clearDb, teardownTestDb };
