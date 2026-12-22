const { DateTime } = require('luxon');
const Transaction = require('../models/Transaction');
const { centsToDollars } = require('../utils/money');

// Monday boundaries use calendar math in the viewer's zone, including 23/25-hour days.
async function weeklyReport(userId, { date, timezone, detail }) {
  const selected = date ? DateTime.fromISO(date, { zone: timezone }) : DateTime.now().setZone(timezone);
  const monday = selected.startOf('week');
  const first = monday.minus({ weeks: 7 });
  const end = monday.plus({ weeks: 1 });
  const boundaries = Array.from({ length: 9 }, (_, i) => first.plus({ weeks: i }).toJSDate());
  const facets = {
    weeks: [
      {
        $bucket: {
          groupBy: '$date',
          boundaries,
          output: {
            credit: { $sum: { $cond: [{ $eq: ['$type', 'credit'] }, '$amountCents', 0] } },
            debit: { $sum: { $cond: [{ $eq: ['$type', 'debit'] }, '$amountCents', 0] } }
          }
        }
      }
    ]
  };
  if (detail) {
    facets.categories = [
      { $match: { type: 'debit', date: { $gte: monday.toJSDate() } } },
      { $group: { _id: '$category', total: { $sum: '$amountCents' } } },
      { $sort: { total: -1, _id: 1 } },
      { $limit: 5 }
    ];
  }
  const [result] = await Transaction.aggregate([
    { $match: { userId, date: { $gte: first.toJSDate(), $lt: end.toJSDate() } } },
    { $facet: facets }
  ]);
  const totals = new Map(result.weeks.map((row) => [row._id.getTime(), row]));
  const weeks = boundaries.slice(0, 8).map((start, i) => {
    const { credit = 0, debit = 0 } = totals.get(start.getTime()) || {};
    return {
      week_start: first.plus({ weeks: i }).toISODate(),
      total_credit: centsToDollars(credit),
      total_debit: centsToDollars(debit),
      net_flow: centsToDollars(credit - debit)
    };
  });
  if (!detail) return weeks;
  const categories = result.categories.map((row) => ({
    category: row._id,
    amount: centsToDollars(row.total)
  }));
  const remaining =
    (totals.get(monday.toMillis())?.debit || 0) -
    result.categories.reduce((sum, row) => sum + row.total, 0);
  if (remaining) categories.push({ category: null, amount: centsToDollars(remaining) });
  return { weeks, categories };
}

module.exports = { weeklyReport };
