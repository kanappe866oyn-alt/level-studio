-- (2026-12-22) School gallery tables. Spec: docs/superpowers/specs/2026-12-22-school-gallery-design.md
CREATE TABLE gallery_profiles (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  nickname TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE TABLE gallery_items (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  school TEXT NOT NULL,          -- tid
  stage_id TEXT,                 -- 元の保存した作品（消されたら NULL のまま残す）
  sentence TEXT NOT NULL,        -- 1文（最大 200 文字）
  sentence_key TEXT NOT NULL,    -- まとまりの印
  title TEXT NOT NULL,
  bytes INTEGER NOT NULL,
  chunks INTEGER NOT NULL,
  thumb TEXT NOT NULL,           -- 絵（JPEG, base64）
  walks INTEGER NOT NULL DEFAULT 0,
  tries INTEGER NOT NULL DEFAULT 0,   -- 「この1文で作ってみる」を押された数
  from_item TEXT,                     -- 「この1文で作ってみる」から作られたときの元の作品
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX gallery_school ON gallery_items(school, created_at);
CREATE INDEX gallery_sentence ON gallery_items(school, sentence_key);
CREATE UNIQUE INDEX gallery_one_per_stage ON gallery_items(user_id, stage_id);
CREATE TABLE gallery_chunks (
  item_id TEXT NOT NULL REFERENCES gallery_items(id) ON DELETE CASCADE,
  n INTEGER NOT NULL,
  data TEXT NOT NULL,
  PRIMARY KEY (item_id, n)
);
CREATE TABLE gallery_sentences (
  school TEXT NOT NULL,
  sentence_key TEXT NOT NULL,
  compare_opens INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (school, sentence_key)
);
-- 同じ人の同じ日の重複を数えないための一時的な記録（7日で消す）
CREATE TABLE gallery_daily (
  target TEXT NOT NULL,       -- item id か sentence key
  kind TEXT NOT NULL CHECK (kind IN ('walk','try','compare')),
  user_id TEXT NOT NULL,
  day TEXT NOT NULL,
  PRIMARY KEY (target, kind, user_id, day)
);
