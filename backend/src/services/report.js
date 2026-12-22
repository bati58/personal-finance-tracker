const { DateTime } = require('luxon');
const { query } = require('../db');
const { minorUnitsToBirr } = require('../utils/money');

async function weeklyReport(userId, { date, timezone, detail }) {
  const selected = date ? DateTime.fromISO(date, { zone: timezone }) : DateTime.now().setZone(timezone);
  const first = selected.startOf('week').minus({ weeks: 7 });
  // Local Mondays account for daylight saving. The ninth boundary is exclusive.
  const boundaries = Array.from({ length: 9 }, (_, i) => first.plus({ weeks: i }).toJSDate());
  const params = [userId, ...boundaries];
  const result = await query(
    `WITH buckets AS (
    SELECT width_bucket(occurred_at, ARRAY[$2,$3,$4,$5,$6,$7,$8,$9]::timestamptz[]) AS week,
           type, amount_cents FROM public.transactions
    WHERE user_id=$1 AND occurred_at >= $2::timestamptz AND occurred_at < $10::timestamptz
  )
  SELECT week,
    sum(amount_cents) FILTER (WHERE type='credit') AS credit,
    sum(amount_cents) FILTER (WHERE type='debit') AS debit
    FROM buckets GROUP BY week`,
    params
  );
  const totals = new Map(result.rows.map((row) => [Number(row.week), row]));
  const weeks = boundaries.slice(0, 8).map((_, i) => {
    const data = totals.get(i + 1);
    const credit = Number(data?.credit || 0);
    const debit = Number(data?.debit || 0);
    return {
      week_start: first.plus({ weeks: i }).toISODate(),
      total_credit: minorUnitsToBirr(credit),
      total_debit: minorUnitsToBirr(debit),
      net_flow: minorUnitsToBirr(credit - debit)
    };
  });
  if (!detail) return weeks;

  const { rows } = await query(
    `SELECT category, sum(amount_cents) AS total FROM public.transactions
    WHERE user_id=$1 AND type='debit' AND occurred_at >= $2 AND occurred_at < $3
    GROUP BY category ORDER BY total DESC, category LIMIT 5`,
    [userId, boundaries[7], boundaries[8]]
  );
  const categories = rows.map((row) => ({
    category: row.category,
    amount: minorUnitsToBirr(Number(row.total))
  }));
  const remaining =
    Number(totals.get(8)?.debit || 0) - rows.reduce((sum, row) => sum + Number(row.total), 0);
  if (remaining > 0) categories.push({ category: null, amount: minorUnitsToBirr(remaining) });
  return { weeks, categories };
}

module.exports = { weeklyReport };
