-- Run with npm --prefix backend run db:seed -- --email=your-account@example.com
-- In pgAdmin, run BEGIN and SET LOCAL before this statement, then COMMIT afterwards.
-- Example: BEGIN; SET LOCAL app.seed_email = 'your-account@example.com';
-- Amounts in the list below are Ethiopian birr, with 100 santim per birr.
WITH target AS (
  SELECT id FROM public.users
  WHERE email = lower(btrim(current_setting('app.seed_email')))
  FOR UPDATE
),
highlights (key, weeks_ago, type, category, birr, note) AS (
  VALUES
    ('salary',    0, 'credit', 'Salary',    22500.00, 'Monthly payroll'),
    ('groceries', 0, 'debit',  'Groceries',  1368.00, 'Fresh market'),
    ('transport', 0, 'debit',  'Transport',   620.00, 'Transit pass'),
    ('dining',    0, 'debit',  'Dining',      845.00, 'Lunch with family'),
    ('utilities', 0, 'debit',  'Utilities',  1230.00, 'Electricity'),
    ('shopping',  0, 'debit',  'Shopping',    749.90, 'Running shoes'),
    ('income1',   1, 'credit', 'Freelance', 16500.00, 'Design project'),
    ('rent1',     1, 'debit',  'Housing',    7500.00, 'Rent'),
    ('income2',   2, 'credit', 'Freelance',  8600.00, 'Illustration'),
    ('food2',     2, 'debit',  'Groceries',  3500.00, 'Household supplies'),
    ('income3',   3, 'credit', 'Salary',    19000.00, 'Monthly payroll'),
    ('study3',    3, 'debit',  'Education', 12500.00, 'Tuition'),
    ('income4',   4, 'credit', 'Freelance', 12500.00, 'Consulting'),
    ('health4',   4, 'debit',  'Health',     7400.00, 'Dental care'),
    ('income5',   5, 'credit', 'Freelance', 14500.00, 'Website project'),
    ('travel5',   5, 'debit',  'Travel',     4200.00, 'Weekend trip'),
    ('income6',   6, 'credit', 'Freelance', 11000.00, 'Photography'),
    ('rent6',     6, 'debit',  'Housing',    7300.00, 'Rent'),
    ('income7',   7, 'credit', 'Salary',    15500.00, 'Monthly payroll'),
    ('shop7',     7, 'debit',  'Shopping',   5800.00, 'Home supplies')
),
-- Additional entries land on different days of ten completed weeks in Addis Ababa.
recurring (slot, type, category, birr, note) AS (
  VALUES
    (1,  'debit',  'Transport',    95.00, 'Minibus to work'),
    (2,  'debit',  'Dining',      255.00, 'Lunch in Bole'),
    (3,  'debit',  'Groceries',   820.00, 'Vegetables and teff'),
    (4,  'debit',  'Utilities',   240.00, 'Mobile data'),
    (5,  'debit',  'Coffee',       65.00, 'Morning macchiato'),
    (6,  'debit',  'Transport',   185.00, 'Ride home'),
    (7,  'debit',  'Shopping',    455.00, 'Household essentials'),
    (8,  'credit', 'Freelance',  4650.00, 'Editing work'),
    (9,  'debit',  'Dining',      425.00, 'Dinner with friends'),
    (10, 'debit',  'Leisure',     310.00, 'Weekend film')
),
samples AS (
  SELECT key, type, category, birr, note,
         current_timestamp - weeks_ago * interval '7 days' AS occurred_at
  FROM highlights
  UNION ALL
  SELECT 'week-' || weeks_ago || '-' || slot, type, category,
         round(birr * (80 + (weeks_ago * 17 + slot * 13) % 51) / 100, 2), note,
         (date_trunc('week', current_timestamp AT TIME ZONE 'Africa/Addis_Ababa')
            - weeks_ago * interval '7 days'
            + ((slot - 1) * 2 / 3) * interval '1 day'
            + (8 + slot % 4 * 3) * interval '1 hour') AT TIME ZONE 'Africa/Addis_Ababa'
  FROM generate_series(2, 11) AS weeks(weeks_ago) CROSS JOIN recurring
),
inserted AS (
  INSERT INTO public.transactions (id, user_id, type, category, amount_cents, note, occurred_at)
  SELECT left(encode(sha256(convert_to('folio-sample-v1:' || target.id || ':' || samples.key, 'UTF8')), 'hex'), 24),
         target.id, type, category, (birr * 100)::bigint, note, samples.occurred_at
  FROM target CROSS JOIN samples
  ON CONFLICT (id) DO NOTHING
  RETURNING user_id
),
budget AS (
  UPDATE public.users SET weekly_budget_cents = 850000, updated_at = now()
  WHERE id IN (SELECT user_id FROM inserted)
    AND weekly_budget_cents IS NULL
    AND NOT EXISTS (SELECT 1 FROM public.transactions t WHERE t.user_id = public.users.id)
  RETURNING id
)
SELECT EXISTS (SELECT 1 FROM target) AS found,
       (SELECT count(*)::integer FROM inserted) AS inserted,
       EXISTS (SELECT 1 FROM budget) AS budget_added;
-- In pgAdmin finish the transaction with COMMIT;
