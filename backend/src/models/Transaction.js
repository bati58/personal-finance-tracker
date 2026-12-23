const { query, newId, streamRows } = require('../db');
const { minorUnitsToBirr } = require('../utils/money');

function entry(row) {
  if (!row) return null;
  return {
    id: row.id,
    userId: row.user_id,
    type: row.type,
    amount: minorUnitsToBirr(Number(row.amount_cents)),
    category: row.category,
    note: row.note,
    date: new Date(row.occurred_at),
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

async function create(userId, { type, amount, category, date, note = '' }) {
  const result = await query(
    `INSERT INTO public.transactions
    (id,user_id,type,amount_cents,category,occurred_at,note)
    VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
    [newId(), userId, type, amount, category, date, note]
  );
  return entry(result.rows[0]);
}

async function get(userId, id) {
  const result = await query('SELECT * FROM public.transactions WHERE user_id=$1 AND id=$2', [
    userId,
    id
  ]);
  return entry(result.rows[0]);
}

async function update(userId, id, { type, amount, category, date, note }) {
  const result = await query(
    `UPDATE public.transactions SET
    type=coalesce($3,type), amount_cents=coalesce($4,amount_cents),
    category=coalesce($5,category), occurred_at=coalesce($6,occurred_at), note=coalesce($7,note),
    updated_at=now() WHERE user_id=$1 AND id=$2 RETURNING *`,
    [userId, id, type ?? null, amount ?? null, category ?? null, date ?? null, note ?? null]
  );
  return entry(result.rows[0]);
}

async function remove(userId, id) {
  const result = await query('DELETE FROM public.transactions WHERE user_id=$1 AND id=$2 RETURNING id', [
    userId,
    id
  ]);
  return result.rows[0];
}

// The form records minutes, so entries often share an occurrence time.
const newest = 'occurred_at DESC, created_at DESC, id DESC';
const orderBy = {
  newest,
  oldest: 'occurred_at ASC, created_at ASC, id ASC',
  highest: `amount_cents DESC, ${newest}`,
  lowest: `amount_cents ASC, ${newest}`
};

function whereClause(userId, filters) {
  const values = [userId];
  const clauses = ['user_id=$1'];
  const bind = (value) => `$${values.push(value)}`;
  if (filters.type) clauses.push(`type=${bind(filters.type)}`);
  if (filters.category) clauses.push(`category=${bind(filters.category)}`);
  if (filters.exclude_category) {
    clauses.push(`category <> ALL(${bind(filters.exclude_category)}::text[])`);
  }
  if (filters.start_date) clauses.push(`occurred_at >= ${bind(filters.start_date)}`);
  if (filters.end_date) clauses.push(`occurred_at <= ${bind(filters.end_date)}`);
  if (filters.q) {
    const term = bind(filters.q);
    clauses.push(
      `(strpos(lower(category), lower(${term})) > 0 OR strpos(lower(note), lower(${term})) > 0)`
    );
  }
  return { where: clauses.join(' AND '), values };
}

async function list(userId, filters) {
  const { where, values } = whereClause(userId, filters);
  const order = orderBy[filters.sort];
  const page = `LIMIT $${values.length + 1} OFFSET $${values.length + 2}`;
  const [data, count] = await Promise.all([
    query(`SELECT * FROM public.transactions WHERE ${where} ORDER BY ${order} ${page}`, [
      ...values,
      filters.limit,
      filters.offset
    ]),
    query(`SELECT count(*) AS total FROM public.transactions WHERE ${where}`, values)
  ]);
  return { items: data.rows.map(entry), total: Number(count.rows[0].total) };
}

async function* exportRows(userId, filters) {
  const { where, values } = whereClause(userId, filters);
  const sql = `SELECT * FROM public.transactions WHERE ${where} ORDER BY ${orderBy[filters.sort]}`;
  for await (const row of streamRows(sql, values)) yield entry(row);
}

module.exports = { get, create, update, remove, list, exportRows };
