const { Readable } = require('node:stream');
const { pipeline } = require('node:stream/promises');
const Transaction = require('../models/Transaction');

function fields({ amount, ...values }) {
  if (amount !== undefined) values.amountCents = amount;
  return values;
}

const create = (userId, values) => Transaction.create({ ...fields(values), userId });
const get = (userId, _id) => Transaction.findOne({ userId, _id });
const remove = (userId, _id) => Transaction.findOneAndDelete({ userId, _id });
const update = (userId, _id, values) =>
  Transaction.findOneAndUpdate(
    { userId, _id },
    { $set: fields(values) },
    { returnDocument: 'after', runValidators: true }
  );

function queryFor(userId, { type, category, q, start_date, end_date }) {
  const filter = { userId };
  if (type) filter.type = type;
  if (category) filter.category = category;
  if (q) {
    const pattern = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ category: pattern }, { note: pattern }];
  }
  if (start_date || end_date) {
    filter.date = {};
    if (start_date) filter.date.$gte = start_date;
    if (end_date) filter.date.$lte = end_date;
  }
  return filter;
}

const sorts = {
  newest: { date: -1, _id: -1 },
  oldest: { date: 1, _id: 1 },
  highest: { amountCents: -1, _id: -1 },
  lowest: { amountCents: 1, _id: 1 }
};

async function list(userId, filters) {
  const query = queryFor(userId, filters);
  const [items, total] = await Promise.all([
    Transaction.find(query).sort(sorts[filters.sort]).skip(filters.offset).limit(filters.limit),
    Transaction.countDocuments(query)
  ]);
  return { items, total };
}

function csvText(value = '') {
  const escaped = value.replace(/"/g, '""');
  const prefix = /^\s*[=+@\-＝＋＠－]|^[\t\r\n]/u.test(escaped) ? "'" : '';
  return `"${prefix}${escaped}"`;
}

async function* csvRows(cursor) {
  try {
    yield 'Date (UTC),Type,Category,Note,Amount (USD)\r\n';
    for await (const item of cursor) {
      yield `${[
        item.date.toISOString(),
        item.type,
        csvText(item.category),
        csvText(item.note),
        (item.amountCents / 100).toFixed(2)
      ].join(',')}\r\n`;
    }
  } finally {
    await cursor.close();
  }
}

function exportCsv(userId, filters, destination) {
  const cursor = Transaction.find(queryFor(userId, filters)).sort(sorts[filters.sort]).lean().cursor();
  return pipeline(Readable.from(csvRows(cursor)), destination);
}

module.exports = { create, get, update, remove, list, exportCsv };
