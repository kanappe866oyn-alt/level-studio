-- (2026-12-14, ch.79) Daily AI-proxy call counts, per user and per model. day is the America/Los_Angeles date (YYYY-MM-DD).
-- Rows older than keepDays are deleted by dropOld(); no foreign key so counting stays one cheap statement.
CREATE TABLE ai_user_usage (
  day TEXT NOT NULL,
  user_id TEXT NOT NULL,
  calls INTEGER NOT NULL,
  PRIMARY KEY (day, user_id)
);
CREATE TABLE ai_model_usage (
  day TEXT NOT NULL,
  model TEXT NOT NULL,
  calls INTEGER NOT NULL,
  PRIMARY KEY (day, model)
);
