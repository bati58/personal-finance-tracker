const { query } = require('../db');

async function create(digest, userId, expiresAt, version) {
  await query('DELETE FROM public.sessions WHERE expires_at <= now()');
  // Serialize sign-in with password replacement, including a login already checking the old hash.
  const result = await query(
    `INSERT INTO public.sessions (digest,user_id,expires_at)
     SELECT $1,id,$3 FROM public.users WHERE id=$2 AND auth_version=$4 FOR UPDATE RETURNING user_id`,
    [digest, userId, expiresAt, version]
  );
  return result.rows.length === 1;
}

async function owner(digest) {
  const result = await query(
    'SELECT user_id FROM public.sessions WHERE digest=$1 AND expires_at > now()',
    [digest]
  );
  return result.rows[0]?.user_id;
}

function revoke(digest) {
  return query('DELETE FROM public.sessions WHERE digest=$1', [digest]);
}

module.exports = { create, owner, revoke };
