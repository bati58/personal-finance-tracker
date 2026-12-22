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
  const user = await User.findOne({ email }).select('+passwordHash');
  const matches = await bcrypt.compare(password, user?.passwordHash || dummyPassword);
  return matches ? user : null;
}

function signToken(user) {
  return jwt.sign({ sub: user.id }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
    algorithm: 'HS256'
  });
}

function verifyToken(token) {
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
    return typeof payload.sub === 'string' && /^[a-f\d]{24}$/i.test(payload.sub) && payload.exp
      ? payload.sub
      : null;
  } catch {
    return null;
  }
}

async function createSession(userId) {
  const token = randomBytes(32).toString('hex');
  await Session.create({ _id: digest(token), userId, expiresAt: new Date(Date.now() + SESSION_MS) });
  return token;
}

async function sessionUser(token) {
  const session = await Session.findOne({ _id: digest(token), expiresAt: { $gt: new Date() } }).lean();
  return session?.userId;
}

function revokeSession(token) {
  return Session.deleteOne({ _id: digest(token) });
}

module.exports = {
  register,
  login,
  signToken,
  verifyToken,
  createSession,
  sessionUser,
  revokeSession,
  SESSION_MS
};
