const { createHash } = require('node:crypto');
const { isIP } = require('node:net');
const jwt = require('jsonwebtoken');

const production = process.env.NODE_ENV === 'production';
const trustedProxies = (process.env.TRUSTED_PROXIES || '')
  .split(',')
  .map((address) => address.trim())
  .filter(Boolean);
if (!trustedProxies.every(isIP)) throw new Error('TRUSTED_PROXIES requires exact proxy IP addresses.');
const origins = (process.env.CORS_ORIGINS || (production ? '' : 'http://localhost:5173'))
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

function validateConfig() {
  const secret = process.env.JWT_SECRET || '';
  const retiredKey = '8b5d78fb1695bb6d5e1593f286ba1b0cf8c140347c8d25676746c4e88c38091b';
  if (
    Buffer.byteLength(secret.trim()) < 32 ||
    createHash('sha256').update(secret).digest('hex') === retiredKey
  ) {
    throw new Error('Set JWT_SECRET to a new, private random key of at least 32 bytes.');
  }
  try {
    const token = jwt.sign({}, secret, { expiresIn: process.env.JWT_EXPIRES_IN || '7d' });
    jwt.verify(token, secret, { algorithms: ['HS256'] });
  } catch {
    throw new Error('JWT_EXPIRES_IN must be a positive duration such as 1h or 7d.');
  }
  if (!process.env.DATABASE_URL && !process.env.PGDATABASE) {
    throw new Error('Set PGDATABASE or DATABASE_URL for PostgreSQL.');
  }
  if (
    !origins.length ||
    !origins.every((value) => {
      try {
        const url = new URL(value);
        return (
          url.origin === value &&
          (url.protocol === 'https:' || (!production && url.protocol === 'http:'))
        );
      } catch {
        return false;
      }
    })
  )
    throw new Error('Set CORS_ORIGINS to exact frontend origins. Production requires HTTPS.');
}

module.exports = { origins, trustedProxies, validateConfig };
