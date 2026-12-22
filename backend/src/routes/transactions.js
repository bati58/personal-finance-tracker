const express = require('express');
const service = require('../services/transactions');
const validate = require('../middleware/validate');
const {
  transactionCreateSchema,
  transactionUpdateSchema,
  listSchema,
  idSchema
} = require('../validators/transaction');
const { sendError, sendValidationError } = require('../utils/errors');

const router = express.Router();
const missing = (res) => sendError(res, 404, 'Transaction not found.', 'NOT_FOUND');

router.post('/', validate(transactionCreateSchema), async (req, res) => {
  res.status(201).json(await service.create(req.user.id, req.validated));
});

router.get('/', validate(listSchema, 'query'), async (req, res) => {
  const { items, total } = await service.list(req.user.id, req.validated);
  res.set('X-Total-Count', String(total)).json(items);
});

router.get('/export.csv', validate(listSchema, 'query'), async (req, res) => {
  res.attachment('transactions.csv').type('text/csv');
  await service.exportCsv(req.user.id, req.validated, res);
});

router.param('id', (req, res, next) => {
  if (!idSchema.safeParse(req.params).success)
    return sendValidationError(res, 'Invalid transaction ID.');
  next();
});

router.get('/:id', async (req, res) => {
  const item = await service.get(req.user.id, req.params.id);
  return item ? res.json(item) : missing(res);
});

router.put('/:id', validate(transactionUpdateSchema), async (req, res) => {
  const item = await service.update(req.user.id, req.params.id, req.validated);
  return item ? res.json(item) : missing(res);
});

router.delete('/:id', async (req, res) => {
  const item = await service.remove(req.user.id, req.params.id);
  return item ? res.sendStatus(204) : missing(res);
});

module.exports = router;
