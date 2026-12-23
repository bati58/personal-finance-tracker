const { z } = require('zod');
const { MAX_CENTS, birrToMinorUnits } = require('../utils/money');

const amount = z
  .union([z.number(), z.string()])
  .transform(birrToMinorUnits)
  .pipe(z.number().int().min(1).max(MAX_CENTS));
const type = z.enum(['credit', 'debit']);
const category = z.string().trim().min(1).max(64);
const isoDate = z.string().date();
const instant = z
  .string()
  .datetime({ offset: true })
  .refine((value) => Number.isFinite(Date.parse(value)), 'Invalid timestamp');
const date = z.union([isoDate, instant]).transform((value) => new Date(value));
const transactionCreateSchema = z
  .object({
    type,
    amount,
    category,
    date,
    note: z.string().trim().max(180).optional()
  })
  .strict();
const transactionUpdateSchema = transactionCreateSchema
  .partial()
  .refine((fields) => Object.keys(fields).length > 0, 'Include at least one field');

const integer = (min, max) =>
  z.string().regex(/^\d+$/).transform(Number).pipe(z.number().int().min(min).max(max));

const listSchema = z
  .object({
    type: type.optional(),
    category: category.optional(),
    exclude_category: z
      .union([category.transform((value) => [value]), z.array(category).min(1).max(5)])
      .optional(),
    q: z.string().trim().max(180).optional(),
    start_date: date.optional(),
    end_date: z
      .union([isoDate.transform((value) => `${value}T23:59:59.999Z`), instant])
      .transform((value) => new Date(value))
      .optional(),
    sort: z.enum(['newest', 'oldest', 'highest', 'lowest']).default('newest'),
    limit: integer(1, 500).default(200),
    offset: integer(0, 2_147_483_647).default(0)
  })
  .strict()
  .refine(
    ({ start_date, end_date }) => !start_date || !end_date || start_date <= end_date,
    'End date must be on or after start date'
  );

const idSchema = z.object({ id: z.string().regex(/^[a-f\d]{24}$/i) });
const budgetSchema = z.object({ amount: amount.nullable() }).strict();

module.exports = {
  transactionCreateSchema,
  transactionUpdateSchema,
  listSchema,
  idSchema,
  budgetSchema
};
