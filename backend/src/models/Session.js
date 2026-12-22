const { query } = require('../db');

async function create(digest, userId, expiresAt) {
  await query('DELETE FROM folio.sessions WHERE expires_at <= now()');
  await query('INSERT INTO folio.sessions (digest,user_id,expires_at) VALUES ($1,$2,$3)', [
    digest,
    userId,
    expiresAt
  ]);
}

async function owner(digest) {
  const result = await query(
    'SELECT user_id FROM folio.sessions WHERE digest=$1 AND expires_at > now()',
    [digest]
  );
  return result.rows[0]?.user_id;
}

function revoke(digest) {
  return query('DELETE FROM folio.sessions WHERE digest=$1', [digest]);
}

module.exports = { create, owner, revoke };
