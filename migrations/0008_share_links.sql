-- (2026-12-22, ch.94) Share links: a copy of one saved stage that anyone with the link can walk (no sign-in, never listed).
-- The id is the secret part of the link (crypto.randomUUID, 122 random bits). One link per saved stage.
CREATE TABLE share_links (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  stage_id TEXT NOT NULL,
  title TEXT NOT NULL,
  bytes INTEGER NOT NULL,
  chunks INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE UNIQUE INDEX share_one_per_stage ON share_links(user_id, stage_id);
CREATE TABLE share_chunks (
  link_id TEXT NOT NULL REFERENCES share_links(id) ON DELETE CASCADE,
  n INTEGER NOT NULL,
  data TEXT NOT NULL,
  PRIMARY KEY (link_id, n)
);
