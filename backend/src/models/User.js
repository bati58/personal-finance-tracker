const { query, newId } = require('../db');
const { minorUnitsToBirr } = require('../utils/money');

const fields = 'id, name, email, weekly_budget_cents, created_at, updated_at';
function publicUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    weeklyBudget:
      row.weekly_budget_cents == null ? null : minorUnitsToBirr(Number(row.weekly_budget_cents)),
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

async function create({ name, email, passwordHash }) {
  const result = await query(
    `INSERT INTO public.users (id, name, email, password_hash)
    VALUES ($1, $2, $3, $4) RETURNING ${fields}`,
    [newId(), name, email, passwordHash]
  );
  return publicUser(result.rows[0]);
}

async function findById(id) {
  const result = await query(`SELECT ${fields} FROM public.users WHERE id=$1`, [id]);
  return publicUser(result.rows[0]);
}

async function credentials(email) {
  const result = await query(`SELECT ${fields}, password_hash FROM public.users WHERE email=$1`, [email]);
  return { user: publicUser(result.rows[0]), hash: result.rows[0]?.password_hash };
}

async function setBudget(id, cents) {
  const result = await query(
    `UPDATE public.users SET weekly_budget_cents=$2, updated_at=now()
    WHERE id=$1 RETURNING ${fields}`,
    [id, cents]
  );
  return publicUser(result.rows[0]);
}

module.exports = { create, findById, credentials, setBudget };
