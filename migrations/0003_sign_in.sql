-- Slowed and Reverb: the site's own Google sign-in (accounts and sessions).
-- shipsite_users         one row per Google account that signed in (sub = Google's id)
-- shipsite_sessions      one row per live browser session (only the SHA-256 of the cookie token)
-- shipsite_oauth_states  the state/nonce of a sign-in in flight (one row per /api/auth/google/start)
-- The Worker ensures the same DDL at run time (SCHEMA in worker.mjs); this file
-- is what the D1 migrations apply so a fresh database is ready before the first visitor.

CREATE TABLE IF NOT EXISTS shipsite_users (
  sub TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  name TEXT,
  picture TEXT,
  visitor_id TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS shipsite_sessions (
  id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE,
  user_sub TEXT NOT NULL,
  user_email TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS shipsite_sessions_token ON shipsite_sessions (token_hash);
CREATE INDEX IF NOT EXISTS shipsite_sessions_user ON shipsite_sessions (user_sub, expires_at);

CREATE TABLE IF NOT EXISTS shipsite_oauth_states (
  state TEXT PRIMARY KEY,
  nonce TEXT NOT NULL,
  return_to TEXT NOT NULL,
  redirect_uri TEXT NOT NULL,
  created_at TEXT NOT NULL
);