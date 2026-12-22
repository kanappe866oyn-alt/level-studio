-- (2026-12-22) A work published without a sentence (only its title): has_sentence 0. Such a work never offers
-- 「この1文で作ってみる」 or 「同じ1文」 and gets a sentence_key of its own, so it is never grouped with others.
ALTER TABLE gallery_items ADD COLUMN has_sentence INTEGER NOT NULL DEFAULT 1;
