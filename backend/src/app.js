const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const { isReady } = require('./db');
const { rateLimit } = require('express-rate-limit');
const { origins, trustedProxies } = require('./config');
const transactionsRouter = require('./routes/transactions');
const reportRouter = require('./routes/report');
const authRouter = require('./routes/auth');
const { authMiddleware } = require('./middleware/auth');
const { sendError } = require('./utils/errors');

const app = express();
if (trustedProxies.length) app.set('trust proxy', trustedProxies);
app.use(helmet());
app.use((req, res, next) => {
  res.set('Cache-Control', 'no-store');
  if (req.headers.origin && !origins.includes(req.headers.origin)) {
    return sendError(res, 403, 'Origin is not allowed.', 'FORBIDDEN');
  }
  next();
});
app.use(cors({ origin: origins, credentials: true, exposedHeaders: ['X-Total-Count'] }));
if (process.env.NODE_ENV !== 'test') {
  // Never log credentials, request bodies or free-text searches.
  app.use(morgan(':method :status :response-time ms'));
}
app.get('/health', async (_req, res) => {
  const ready = await isReady();
  res.status(ready ? 200 : 503).json({ status: ready ? 'ok' : 'unavailable' });
});
app.use(
  rateLimit({
    windowMs: 60_000,
    limit: 240,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    handler: (_req, res) =>
      sendError(res, 429, 'Too many requests. Try again in a minute.', 'RATE_LIMIT')
  })
);
app.use(express.json({ limit: '16kb', inflate: false }));
app.use('/auth', authRouter);
app.use('/transactions', authMiddleware, transactionsRouter);
app.use('/report', authMiddleware, reportRouter);
app.use((_req, res) => sendError(res, 404, 'Route not found.', 'NOT_FOUND'));

app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (err.code === '23505' && err.constraint === 'users_email_key') {
    return sendError(res, 409, 'Email is already registered.', 'CONFLICT');
  }
  if (err.status === 413) return sendError(res, 413, 'Request is too large.', 'TOO_LARGE');
  if (err.status === 415) return sendError(res, 415, 'Unsupported encoding.', 'UNSUPPORTED');
  if (err.status === 400 || ['23514', '22001', '22021', '22003', '22P02'].includes(err.code)) {
    return sendError(res, 400, 'Invalid request data.', 'VALIDATION_ERROR');
  }
  console.error('API error', req.method, req.route?.path, err.name);
  return sendError(res, 500, 'Unable to complete the request.', 'SERVER_ERROR');
});

module.exports = app;
