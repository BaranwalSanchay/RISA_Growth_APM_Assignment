CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  workspace TEXT NOT NULL,
  actor TEXT NOT NULL,
  expires BIGINT NOT NULL
);
CREATE TABLE IF NOT EXISTS workspaces (
  id TEXT PRIMARY KEY,
  serial INTEGER NOT NULL DEFAULT 0,
  document TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS uploads (
  workspace TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  hash TEXT NOT NULL,
  name TEXT NOT NULL,
  bytes BYTEA NOT NULL,
  parsed TEXT NOT NULL,
  created BIGINT NOT NULL,
  PRIMARY KEY(workspace, hash)
);
CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions(expires);

CREATE TABLE IF NOT EXISTS account_sessions (
  token_hash TEXT PRIMARY KEY REFERENCES sessions(token_hash) ON DELETE CASCADE,
  subject TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS historical_sources (
  hash TEXT PRIMARY KEY,
  bytes BYTEA NOT NULL
);
