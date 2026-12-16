-- (2026-12-15, ch.80) One encrypted Gemini key per signed-in user (AES-GCM, additional data = user_id). The key itself is never stored in plain text.
CREATE TABLE user_keys (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  iv TEXT NOT NULL,          -- 12 bytes, base64url
  data TEXT NOT NULL,        -- AES-GCM ciphertext (tag included), base64url
  last4 TEXT NOT NULL,       -- last 4 characters shown on the page
  created_at INTEGER NOT NULL
);
