const cookie = require('cookie');
const User = require('../models/User');
const { sendError } = require('../utils/errors');
const { sessionUser, verifyToken } = require('../services/auth');

const production = process.env.NODE_ENV === 'production';
const cookieName = production
  ? '__Host-folio'
  : process.env.FOLIO_DEMO === 'true'
    ? 'folio-preview'
    : 'folio';
const cookieOptions = { httpOnly: true, sameSite: 'lax', secure: production, path: '/' };

// A non-simple header requires a successful CORS preflight on cross-origin requests.
function browserSession(req) {
  return req.get('X-Session') === 'cookie';
}

function sessionToken(req) {
  if (!browserSession(req)) return undefined;
  return cookie.parse(req.headers.cookie || '')[cookieName];
}

async function authMiddleware(req, res, next) {
  const token = sessionToken(req);
  const bearer = /^Bearer (\S+)$/i.exec(req.get('Authorization') || '');
  const identity = !token && bearer ? verifyToken(bearer[1]) : null;
  const userId = token ? await sessionUser(token) : identity?.id;
  const user = userId && (await User.findById(userId, identity?.version));
  if (!user) return sendError(res, 401, 'Sign in to continue.', 'UNAUTHORIZED');
  req.user = user;
  return next();
}

module.exports = { authMiddleware, sessionToken, browserSession, cookieName, cookieOptions };
