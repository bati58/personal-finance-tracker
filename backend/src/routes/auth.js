const express = require('express');
const { rateLimit } = require('express-rate-limit');
const auth = require('../services/auth');
const User = require('../models/User');
const {
  registerSchema,
  loginSchema,
  profileSchema,
  changePasswordSchema,
  resetPasswordSchema
} = require('../validators/auth');
const { budgetSchema } = require('../validators/transaction');
const validate = require('../middleware/validate');
const { sendError } = require('../utils/errors');
const {
  authMiddleware,
  browserSession,
  cookieName,
  cookieOptions,
  sessionToken
} = require('../middleware/auth');

const router = express.Router();
const authLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 15,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: (_req, res) =>
    sendError(res, 429, 'Too many attempts. Try again in 15 minutes.', 'RATE_LIMIT')
});

async function respond(req, res, user, status, version = 0) {
  if (!browserSession(req))
    return res.status(status).json({ user, token: auth.signToken(user, version) });
  const previous = sessionToken(req);
  const token = await auth.createSession(user.id, version);
  if (!token) return sendError(res, 401, 'Sign in again with your latest password.', 'UNAUTHORIZED');
  if (previous) await auth.revokeSession(previous);
  res.cookie(cookieName, token, { ...cookieOptions, maxAge: auth.SESSION_MS });
  return res.status(status).json({ user });
}

router.post('/register', authLimit, validate(registerSchema), async (req, res) => {
  const user = await auth.register(req.validated);
  return respond(req, res, user, 201);
});

router.post('/login', authLimit, validate(loginSchema), async (req, res) => {
  const account = await auth.login(req.validated);
  if (!account) return sendError(res, 401, 'Invalid email or password.', 'UNAUTHORIZED');
  return respond(req, res, account.user, 200, account.version);
});

function rejectDemo(_req, res, next) {
  if (process.env.FOLIO_DEMO === 'true') {
    return sendError(res, 403, 'Passwords cannot be changed in the preview.', 'PREVIEW_ONLY');
  }
  return next();
}

router.put(
  '/password',
  rejectDemo,
  authLimit,
  authMiddleware,
  validate(changePasswordSchema),
  async (req, res) => {
    const changed = await auth.changePassword(req.user, req.validated);
    if (!changed) return sendError(res, 400, 'Your current password is incorrect.', 'INVALID_PASSWORD');
    if (browserSession(req)) res.clearCookie(cookieName, cookieOptions);
    return res.sendStatus(204);
  }
);

router.post(
  '/reset-password',
  rejectDemo,
  authLimit,
  validate(resetPasswordSchema),
  async (req, res) => {
    const changed = await auth.resetPassword(req.validated);
    if (!changed)
      return sendError(
        res,
        400,
        'The email or reset code is incorrect or the code has expired.',
        'INVALID_RESET'
      );
    return res.sendStatus(204);
  }
);

router.post('/logout', async (req, res) => {
  const token = sessionToken(req);
  if (token) await auth.revokeSession(token);
  if (browserSession(req)) res.clearCookie(cookieName, cookieOptions);
  return res.sendStatus(204);
});

router.get('/me', authMiddleware, (req, res) => res.json({ user: req.user }));

router.patch('/profile', authMiddleware, validate(profileSchema), async (req, res) => {
  const user = await User.setName(req.user.id, req.validated.name);
  return res.json({ user });
});

router.put('/budget', authMiddleware, validate(budgetSchema), async (req, res) => {
  const user = await User.setBudget(req.user.id, req.validated.amount);
  return res.json({ user });
});

module.exports = router;
