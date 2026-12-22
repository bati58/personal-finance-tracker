const express = require('express');
const { z } = require('zod');
const { IANAZone } = require('luxon');
const validate = require('../middleware/validate');
const { weeklyReport } = require('../services/report');

const router = express.Router();
const query = z
  .object({
    date: z.string().date().optional(),
    timezone: z
      .string()
      .max(80)
      .refine((zone) => IANAZone.isValidZone(zone), 'Invalid time zone')
      .default('UTC'),
    detail: z
      .enum(['true', 'false'])
      .optional()
      .transform((value) => value === 'true')
  })
  .strict();

router.get('/weekly', validate(query, 'query'), async (req, res) => {
  res.json(await weeklyReport(req.user._id, req.validated));
});

module.exports = router;
