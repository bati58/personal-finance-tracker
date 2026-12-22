const express = require('express');
const { rateLimit } = require('express-rate-limit');
const auth = require('../services/auth');
const User = require('../models/User');
const { registerSchema, loginSchema } = require('../validators/auth');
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

async function respond(req, res, user, status) {
  if (!browserSession(req)) return res.status(status).json({ user, token: auth.signToken(user) });
  const previous = sessionToken(req);
  const token = await auth.createSession(user.id);
  if (previous) await auth.revokeSession(previous);
  res.cookie(cookieName, token, { ...cookieOptions, maxAge: auth.SESSION_MS });
  return res.status(status).json({ user });
}

router.post('/register', authLimit, validate(registerSchema), async (req, res) => {
  const user = await auth.register(req.validated);
  return respond(req, res, user, 201);
});

router.post('/login', authLimit, validate(loginSchema), async (req, res) => {
  const user = await auth.login(req.validated);
  if (!user) return sendError(res, 401, 'Invalid email or password.', 'UNAUTHORIZED');
  return respond(req, res, user, 200);
});

router.post('/logout', async (req, res) => {
  const token = sessionToken(req);
  if (token) await auth.revokeSession(token);
  if (browserSession(req)) res.clearCookie(cookieName, cookieOptions);
  return res.sendStatus(204);
});

router.get('/me', authMiddleware, (req, res) => res.json({ user: req.user }));

router.put('/budget', authMiddleware, validate(budgetSchema), async (req, res) => {
  const user = await User.findByIdAndUpdate(
    req.user.id,
    { $set: { weeklyBudgetCents: req.validated.amount } },
    { returnDocument: 'after', runValidators: true }
  );
  return res.json({ user });
});

module.exports = router;
