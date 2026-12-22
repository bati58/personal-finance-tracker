const { randomBytes, createHash } = require('node:crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Session = require('../models/Session');

const SESSION_MS = 7 * 24 * 60 * 60 * 1000;
const digest = (value) => createHash('sha256').update(value).digest('hex');
const rounds = 12;
const dummyPassword = bcrypt.hashSync(randomBytes(32).toString('hex'), rounds);

async function register({ name, email, password }) {
  return User.create({ name, email, passwordHash: await bcrypt.hash(password, rounds) });
}

async function login({ email, password }) {
  const { user, hash, version } = await User.credentials(email);
  const matches = await bcrypt.compare(password, hash || dummyPassword);
  return matches && user ? { user, version } : null;
}

async function changePassword(account, { currentPassword, newPassword }) {
  const { user, hash } = await User.credentials(account.email);
  if (user?.id !== account.id || !(await bcrypt.compare(currentPassword, hash))) return false;
  return User.replacePassword({
    email: account.email,
    hash,
    passwordHash: await bcrypt.hash(newPassword, rounds)
  });
}

async function issueResetCode(email) {
  const code = randomBytes(24).toString('base64url');
  return (await User.saveResetCode(email, digest(code))) ? code : null;
}

async function resetPassword({ email, code, newPassword }) {
  return User.replacePassword({
    email,
    resetDigest: digest(code),
    passwordHash: await bcrypt.hash(newPassword, rounds)
  });
}

function signToken(user, version) {
  return jwt.sign({ sub: user.id, version }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
    algorithm: 'HS256'
  });
}

function verifyToken(token) {
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
    const version = payload.version ?? 0;
    return typeof payload.sub === 'string' &&
      /^[a-f\d]{24}$/i.test(payload.sub) &&
      payload.exp &&
      Number.isSafeInteger(version) &&
      version >= 0 &&
      version <= 2147483647
      ? { id: payload.sub, version }
      : null;
  } catch {
    return null;
  }
}

async function createSession(userId, version = 0) {
  const token = randomBytes(32).toString('hex');
  const created = await Session.create(
    digest(token),
    userId,
    new Date(Date.now() + SESSION_MS),
    version
  );
  return created ? token : null;
}

async function sessionUser(token) {
  return Session.owner(digest(token));
}

function revokeSession(token) {
  return Session.revoke(digest(token));
}

module.exports = {
  register,
  login,
  changePassword,
  issueResetCode,
  resetPassword,
  signToken,
  verifyToken,
  createSession,
  sessionUser,
  revokeSession,
  SESSION_MS
};
