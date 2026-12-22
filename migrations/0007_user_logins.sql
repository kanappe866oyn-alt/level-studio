-- (2026-12-22) Linked sign-ins: a personal Google or Microsoft account the user joined to their LEVEL STUDIO account
-- by their own action on my page (for after graduation, when the university account stops). The main sign-in stays
-- in users.google_sub; each row here is one more way into the same account. Never filled by matching emails.
CREATE TABLE user_logins (
  sub TEXT PRIMARY KEY,          -- same form as users.google_sub: Google's sub, or 'microsoft:<tid>:<sub>'
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider TEXT NOT NULL CHECK (provider IN ('google','microsoft')),
  email TEXT NOT NULL DEFAULT '', -- shown on my page only, never used to find the account
  linked_at INTEGER NOT NULL
);
CREATE INDEX user_logins_user ON user_logins(user_id);
