const { Readable } = require('node:stream');
const { pipeline } = require('node:stream/promises');
const { get, create, update, remove, list, exportRows } = require('../models/Transaction');

function csvText(value = '') {
  const escaped = value.replace(/"/g, '""');
  const prefix = /^\s*[=+@\-＝＋＠－]|^[\t\r\n]/u.test(escaped) ? "'" : '';
  return `"${prefix}${escaped}"`;
}

async function* csvRows(rows) {
  yield 'Date (UTC),Type,Category,Note,Amount (USD)\r\n';
  for await (const item of rows) {
    yield `${[
      item.date.toISOString(),
      item.type,
      csvText(item.category),
      csvText(item.note),
      item.amount.toFixed(2)
    ].join(',')}\r\n`;
  }
}

function exportCsv(userId, filters, destination) {
  return pipeline(Readable.from(csvRows(exportRows(userId, filters))), destination);
}

module.exports = { create, get, update, remove, list, exportCsv };
