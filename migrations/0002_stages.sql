-- (ch.78) Stages saved to an account. The body is the base64 text of gzip made by the client; the server only cuts
-- that text into 1,000,000-character chunks. TEXT, not BLOB: D1 in a Worker turns BLOBs into slow number arrays.
CREATE TABLE stages (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  bytes INTEGER NOT NULL,
  chunks INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX stages_user ON stages(user_id, updated_at);
CREATE TABLE stage_chunks (
  stage_id TEXT NOT NULL REFERENCES stages(id) ON DELETE CASCADE,
  n INTEGER NOT NULL,
  data TEXT NOT NULL,
  PRIMARY KEY (stage_id, n)
);
