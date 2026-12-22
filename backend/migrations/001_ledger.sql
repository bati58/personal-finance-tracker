-- Preserve 24-character identifiers so existing users and linked transactions can be imported.
CREATE TABLE public.users (
  id text PRIMARY KEY CHECK (id ~ '^[a-f0-9]{24}$'),
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 64),
  email text NOT NULL UNIQUE CHECK (email = lower(btrim(email)) AND length(email) BETWEEN 3 AND 254),
  password_hash text NOT NULL,
  weekly_budget_cents bigint CHECK (weekly_budget_cents BETWEEN 1 AND 99999999999999),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.transactions (
  id text PRIMARY KEY CHECK (id ~ '^[a-f0-9]{24}$'),
  user_id text NOT NULL REFERENCES public.users (id) ON DELETE RESTRICT,
  type text NOT NULL CHECK (type IN ('credit', 'debit')),
  amount_cents bigint NOT NULL CHECK (amount_cents BETWEEN 1 AND 99999999999999),
  category text NOT NULL CHECK (length(btrim(category)) BETWEEN 1 AND 64),
  note text NOT NULL DEFAULT '' CHECK (length(note) <= 180),
  occurred_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX transactions_history ON public.transactions (user_id, occurred_at DESC, id DESC);
CREATE INDEX transactions_by_type ON public.transactions (user_id, type, occurred_at DESC, id DESC);

CREATE TABLE public.sessions (
  digest text PRIMARY KEY CHECK (length(digest) = 64),
  user_id text NOT NULL REFERENCES public.users (id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);
CREATE INDEX sessions_expiry ON public.sessions (expires_at);
CREATE INDEX sessions_user ON public.sessions (user_id);
