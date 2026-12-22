const { test, before, after, afterEach } = require('node:test');
const { expect } = require('expect');
const request = require('supertest');
const { setupTestApp, clearDb, teardownTestDb, registerUser } = require('./helpers');

let app;

before(async () => {
  app = await setupTestApp();
});
afterEach(clearDb);
after(teardownTestDb);

test('requires auth for transactions', async () => {
  const response = await request(app).get('/transactions');
  expect(response.status).toBe(401);
});

test('creates, reads, updates, and deletes a transaction', async () => {
  const { body } = await registerUser(app).expect(201);
  const headers = { Authorization: `Bearer ${body.token}` };

  const createResponse = await request(app).post('/transactions').set(headers).send({
    type: 'debit',
    amount: 25.5,
    category: 'Groceries',
    date: new Date().toISOString()
  });

  expect(createResponse.status).toBe(201);
  expect(createResponse.body.id).toBeDefined();

  const listResponse = await request(app).get('/transactions').set(headers);
  expect(listResponse.status).toBe(200);
  expect(listResponse.body.length).toBe(1);

  const txId = createResponse.body.id;
  const updateResponse = await request(app)
    .put(`/transactions/${txId}`)
    .set(headers)
    .send({ amount: 40, category: 'Food' });

  expect(updateResponse.status).toBe(200);
  expect(updateResponse.body.amount).toBe(40);
  expect(updateResponse.body.category).toBe('Food');

  const deleteResponse = await request(app).delete(`/transactions/${txId}`).set(headers);
  expect(deleteResponse.status).toBe(204);
});
