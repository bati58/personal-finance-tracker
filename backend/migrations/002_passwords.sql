-- Version zero keeps existing bearer tokens valid until the first password change.
ALTER TABLE public.users
  ADD COLUMN auth_version integer NOT NULL DEFAULT 0 CHECK (auth_version >= 0),
  ADD COLUMN reset_digest text CHECK (length(reset_digest) = 64),
  ADD COLUMN reset_expires_at timestamptz,
  ADD CONSTRAINT reset_code_complete CHECK ((reset_digest IS NULL) = (reset_expires_at IS NULL));
