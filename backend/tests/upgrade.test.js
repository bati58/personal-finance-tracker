const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const mongoose = require('mongoose');
const request = require('supertest');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { connectDb, disconnectDb } = require('../src/db');

// This file runs in its own Node test process. Only the temporary database is used.
test('production configuration keeps legacy records intact and issues secure cookies', async () => {
  const instance = await MongoMemoryServer.create({
    binary: { version: process.env.MONGOMS_VERSION || '7.0.24' }
  });
  const origin = 'https://tracker.example.test';
  const uri = instance.getUri();
  Object.assign(process.env, {
    NODE_ENV: 'production',
    JWT_SECRET: randomBytes(48).toString('hex'),
    JWT_EXPIRES_IN: '1h',
    CORS_ORIGINS: origin,
    TRUSTED_PROXIES: '127.0.0.1',
    MONGODB_URI: uri
  });

  const client = new mongoose.mongo.MongoClient(uri);
  try {
    const { validateConfig } = require('../src/config');
    validateConfig();
    await client.connect();
    const original = client.db().collection('transactions');
    const existing = {
      _id: new mongoose.Types.ObjectId(),
      userId: new mongoose.Types.ObjectId(),
      type: 'debit',
      amountCents: 1309,
      category: 'Transport',
      date: new Date('2025-07-02T22:05:09.000Z')
    };
    await original.insertOne(existing);
    await original.createIndex({ category: 1 }, { name: 'existing_custom_index' });
    await connectDb(uri);
    const Transaction = require('../src/models/Transaction');
    const result = (await Transaction.findById(existing._id)).toJSON();
    assert.equal(result.amount, 13.09);
    assert.equal(result.note, '');
    assert.deepEqual(await original.findOne({ _id: existing._id }), existing);
    assert.ok(await original.indexExists('existing_custom_index'));
    assert.ok(await original.indexExists('userId_1_date_-1__id_-1'));

    const app = require('../src/app');
    await request(app).get('/health').expect(200);
    const response = await request(app)
      .post('/auth/register')
      .set('Origin', origin)
      .set('X-Session', 'cookie')
      .send({
        name: 'Test User',
        email: 'account@example.test',
        password: randomBytes(24).toString('hex')
      })
      .expect('Access-Control-Allow-Origin', origin)
      .expect(201);
    const cookie = response.headers['set-cookie'][0];
    assert.match(cookie, /^__Host-folio=/);
    assert.match(cookie, /Path=\/.*HttpOnly.*Secure.*SameSite=Lax/);
    assert.equal(response.body.token, undefined);
    await disconnectDb();
    await request(app).get('/health').expect(503);
  } finally {
    await client.close();
    await disconnectDb();
    await instance.stop();
  }
});
