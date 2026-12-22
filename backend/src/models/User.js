const { query, newId, atomic } = require('../db');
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

async function findById(id, tokenVersion = null) {
  const result = await query(
    `SELECT ${fields} FROM public.users WHERE id=$1 AND ($2::integer IS NULL OR auth_version=$2)`,
    [id, tokenVersion]
  );
  return publicUser(result.rows[0]);
}

async function credentials(email) {
  const { rows } = await query(
    `SELECT ${fields}, password_hash, auth_version FROM public.users WHERE email=$1`,
    [email]
  );
  return { user: publicUser(rows[0]), hash: rows[0]?.password_hash, version: rows[0]?.auth_version };
}

async function saveResetCode(email, digest) {
  const result = await query(
    `UPDATE public.users SET reset_digest=$2, reset_expires_at=now() + interval '15 minutes'
      WHERE email=$1 RETURNING id`,
    [email, digest]
  );
  return result.rows.length === 1;
}

// Recheck the proof in the write itself. A concurrent reset or change can only win once.
async function replacePassword({ email, hash, resetDigest, passwordHash }) {
  return atomic(async (client) => {
    const result = await client.query(
      `UPDATE public.users SET password_hash=$2, auth_version=auth_version+1, updated_at=now(),
        reset_digest=NULL, reset_expires_at=NULL
       WHERE email=$1 AND (password_hash=$3 OR (reset_digest=$4 AND reset_expires_at > now()))
       RETURNING id`,
      [email, passwordHash, hash ?? null, resetDigest ?? null]
    );
    if (!result.rows.length) return false;
    await client.query('DELETE FROM public.sessions WHERE user_id=$1', [result.rows[0].id]);
    return true;
  });
}

async function setName(id, name) {
  const result = await query(
    `UPDATE public.users SET name=$2, updated_at=now() WHERE id=$1 RETURNING ${fields}`,
    [id, name]
  );
  return publicUser(result.rows[0]);
}

async function setBudget(id, cents) {
  const result = await query(
    `UPDATE public.users SET weekly_budget_cents=$2, updated_at=now()
    WHERE id=$1 RETURNING ${fields}`,
    [id, cents]
  );
  return publicUser(result.rows[0]);
}

module.exports = { create, findById, credentials, setName, setBudget, saveResetCode, replacePassword };
