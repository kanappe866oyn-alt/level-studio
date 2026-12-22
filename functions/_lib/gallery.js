// (2026-12-22) School gallery rules: who counts as a school member, the sentence key, nicknames, admins.
// The school is always derived on the server from the session; the browser never sends it.
import { sha256Hex } from './crypto.js';
import { getUser, readSessionToken, sameOrigin } from './session.js';
import { json } from './handlers.js';
import { checkTitle, readBody, splitChunks } from './stages.js';
import { normalizeSentence } from '../../src/core/gallerySentence.js';

export { normalizeSentence };

/** Tenant id of personal Microsoft accounts (outlook.com etc.): never a school. */
export const PERSONAL_TENANT = '9188040d-6c67-4c5b-b112-36a304b66dad';
export const GALLERY_LIMITS = { perUser: 10, siteBytes: 60 * 1024 * 1024, thumbBytes: 153600, sentence: 200, nickname: 20, page: 24 };

const reply = (error, status) => ({ response: new Response(JSON.stringify({ error }), { status, headers: { 'Content-Type': 'application/json; charset=utf-8' } }) });

/** The school (Microsoft tenant id) of a Microsoft account whose email ends in .ac.jp, else null. */
export function schoolOf({ sub, email }) {
  const tenant = /^microsoft:([^:]+):/.exec(typeof sub === 'string' ? sub : '')?.[1];
  if (!tenant || tenant === PERSONAL_TENANT) return null;
  return /\.ac\.jp$/i.test(typeof email === 'string' ? email : '') ? tenant : null;
}

/** SHA-256 (hex, 64 chars) of the normalised sentence: the mark that groups works made from the same sentence. */
export const sentenceKey = text => sha256Hex(normalizeSentence(text));

/** Control characters, line breaks and invisible format characters (U+202E turns text around, U+200B hides). */
export const HIDDEN_CHARS = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u;

/** The trimmed nickname (1-20 chars, no control, format characters or line breaks), or null. */
export function checkNickname(raw) {
  if (typeof raw !== 'string') return null;
  const name = raw.trim();
  const length = Array.from(name).length;
  if (length < 1 || length > GALLERY_LIMITS.nickname || HIDDEN_CHARS.test(name)) return null;
  return name;
}

/** { user: {id, email, name, sub}, school } for a signed-in school member, else { response } (401 signed_out / 403 not_school). */
export async function schoolUser(context) {
  const user = await getUser(context);
  if (!user) return reply('signed_out', 401);
  const row = await context.env.DB.prepare('SELECT google_sub FROM users WHERE id = ?').bind(user.id).first();
  const sub = row?.google_sub ?? '';
  const school = schoolOf({ sub, email: user.email });
  if (!school) return reply('not_school', 403);
  return { user: { id: user.id, email: user.email, name: user.name, sub }, school };
}

/** Admins are the user ids listed (comma separated) in GALLERY_ADMINS; empty means nobody. */
export function isAdmin(env, userId) {
  if (!userId) return false;
  return String(env?.GALLERY_ADMINS ?? '').split(',').map(id => id.trim()).filter(Boolean).includes(userId);
}

// ---- routes (the files under functions/api/gallery/ are one-line entry points into these) ----

const error = (code, status) => json({ error: code }, status);
const publicNickname = row => row?.nickname ?? null;

/** schoolUser plus the same-origin rule for cookie writes. */
async function authorize(context, write) {
  const auth = await schoolUser(context);
  if (auth.response) return auth;
  if (write && readSessionToken(context.request)?.via === 'cookie' && !sameOrigin(context.request)) return { response: error('bad_origin', 403) };
  return { ...auth, admin: isAdmin(context.env, auth.user.id) };
}

/** The most common email domain among the school's members (shown as the school's name). */
async function schoolLabel(db, school) {
  const row = await db.prepare(`SELECT lower(substr(email, instr(email, '@') + 1)) AS domain, COUNT(*) AS n FROM users
    WHERE google_sub LIKE ? AND lower(email) LIKE '%.ac.jp' GROUP BY domain ORDER BY n DESC, domain LIMIT 1`).bind(`microsoft:${school}:%`).first();
  return row?.domain ?? '';
}

const headerText = (request, name) => {
  try { return decodeURIComponent(request.headers.get(name) ?? ''); } catch { return null; }
};
/** The trimmed sentence (1-200 characters of plain text), or null. */
const checkSentence = raw => {
  if (typeof raw !== 'string') return null;
  const text = raw.trim();
  const length = Array.from(text).length;
  return length < 1 || length > GALLERY_LIMITS.sentence || HIDDEN_CHARS.test(text) ? null : text;
};

const visibleTo = (item, auth) => item && (item.school === auth.school || auth.admin);

export async function handleGalleryList(context) {
  const auth = await authorize(context, false);
  if (auth.response) return auth.response;
  const db = context.env.DB;
  const url = new URL(context.request.url);
  const wanted = url.searchParams.get('school');
  // ?mine=1: only the caller's own items (the top page marks its saved stages that are published)
  const mine = url.searchParams.get('mine') === '1';
  const school = auth.admin && wanted && !mine ? wanted : auth.school;
  const cursor = Number(url.searchParams.get('cursor'));
  const sentence = url.searchParams.get('sentence');
  // the own items also without a thumb (an upload that failed): the top page still shows 「公開中」 and can withdraw them
  const where = mine ? ['i.school = ?'] : ['i.school = ?', "i.thumb <> ''"];
  const args = [school];
  if (Number.isFinite(cursor) && cursor > 0) { where.push('i.created_at < ?'); args.push(cursor); }
  if (sentence) { where.push('i.sentence_key = ?'); args.push(sentence); }
  if (mine) { where.push('i.user_id = ?'); args.push(auth.user.id); }
  const { results } = await db.prepare(`SELECT i.id, i.user_id, i.stage_id, i.title, i.sentence, i.sentence_key, i.walks, i.created_at, i.updated_at, p.nickname,
      (SELECT COUNT(*) FROM gallery_items o WHERE o.school = i.school AND o.sentence_key = i.sentence_key AND o.id <> i.id AND o.thumb <> '') AS same_count
    FROM gallery_items i LEFT JOIN gallery_profiles p ON p.user_id = i.user_id
    WHERE ${where.join(' AND ')} ORDER BY i.created_at DESC, i.id DESC LIMIT ?`).bind(...args, GALLERY_LIMITS.page + 1).all();
  const page = results.slice(0, GALLERY_LIMITS.page);
  const items = page.map(row => ({
    id: row.id, title: row.title, sentence: row.sentence, sentenceKey: row.sentence_key, nickname: row.nickname ?? null,
    walks: row.walks, sameCount: row.same_count, mine: row.user_id === auth.user.id, createdAt: row.created_at, updatedAt: row.updated_at,
    // the saved stage it came from, only for the owner (another person's stage ids never leave the server)
    ...(row.user_id === auth.user.id ? { stageId: row.stage_id } : {}),
  }));
  const next = results.length > page.length ? page[page.length - 1].created_at : null;
  return json({ school: { label: await schoolLabel(db, school) }, admin: auth.admin, items, next });
}

export async function handleGallerySchools(context) {
  const auth = await authorize(context, false);
  if (auth.response) return auth.response;
  if (!auth.admin) return error('not_found', 404);
  const db = context.env.DB;
  const { results } = await db.prepare("SELECT school, COUNT(*) AS items FROM gallery_items WHERE thumb <> '' GROUP BY school ORDER BY school").all();
  const schools = [];
  for (const row of results) schools.push({ school: row.school, label: await schoolLabel(db, row.school), items: row.items });
  return json({ schools });
}

export async function handleGalleryPublish(context, { now = Date.now() } = {}) {
  const auth = await authorize(context, true);
  if (auth.response) return auth.response;
  const { request } = context;
  const db = context.env.DB;
  const stageId = request.headers.get('x-gallery-stage') ?? '';
  const stage = stageId ? await db.prepare('SELECT id FROM stages WHERE id = ? AND user_id = ?').bind(stageId, auth.user.id).first() : null;
  if (!stage) return error('not_found', 404);
  const title = checkTitle(headerText(request, 'x-gallery-title'));
  if (!title) return error('bad_title', 400);
  const sentence = checkSentence(headerText(request, 'x-gallery-sentence'));
  if (!sentence) return error('bad_sentence', 400);
  const wantedFrom = request.headers.get('x-gallery-from');
  // From that is missing, of another school or not in the lists (no thumb) is ignored: published as a work of its own
  const from = wantedFrom ? await db.prepare("SELECT id, school, sentence_key FROM gallery_items WHERE id = ? AND school = ? AND thumb <> ''").bind(wantedFrom, auth.school).first() : null;
  let fromId = from?.id ?? null;
  let key = from?.sentence_key ?? await sentenceKey(sentence);
  const old = await db.prepare('SELECT id, sentence, sentence_key, from_item, created_at, updated_at FROM gallery_items WHERE user_id = ? AND stage_id = ?').bind(auth.user.id, stage.id).first();
  // a republish without From (the editor forgot where the work came from) keeps the link and its key while the sentence
  // is the same; another sentence drops both
  if (!from && old?.from_item && normalizeSentence(old.sentence) === normalizeSentence(sentence)) {
    fromId = old.from_item;
    key = old.sentence_key;
  }
  const profile = await db.prepare('SELECT nickname FROM gallery_profiles WHERE user_id = ?').bind(auth.user.id).first();
  if (!profile) return error('no_nickname', 409);
  const read = await readBody(request);
  if (read.response) return read.response;
  if (!old) {
    const mine = await db.prepare('SELECT COUNT(*) AS n FROM gallery_items WHERE user_id = ?').bind(auth.user.id).first();
    if (mine.n >= GALLERY_LIMITS.perUser) return error('too_many', 413);
  }
  // D1 holds 500 MB; saved stages may use 300 MB, so all published copies together stay under siteBytes (gzip bytes)
  const used = await db.prepare('SELECT COALESCE(SUM(bytes), 0) AS bytes, COALESCE(SUM(CASE WHEN id = ? THEN bytes END), 0) AS mine FROM gallery_items').bind(old?.id ?? '').first();
  if (used.bytes - used.mine + read.size > GALLERY_LIMITS.siteBytes) return error('server_full', 507);
  const id = old?.id ?? crypto.randomUUID();
  const createdAt = old?.created_at ?? now;
  // never let updatedAt stand still: it is the cache-buster of the thumb URL. The thumb is emptied and comes again
  // with PUT /:id/thumb; until then the item stays out of the lists (walks and tries are kept on a republish).
  const updatedAt = Math.max(now, (old?.updated_at ?? 0) + 1);
  const parts = splitChunks(read.body);
  await db.batch([
    db.prepare('DELETE FROM gallery_chunks WHERE item_id = ?').bind(id),
    db.prepare(`INSERT INTO gallery_items (id, user_id, school, stage_id, sentence, sentence_key, title, bytes, chunks, thumb, from_item, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, '', ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET sentence = excluded.sentence, sentence_key = excluded.sentence_key, title = excluded.title, bytes = excluded.bytes,
        chunks = excluded.chunks, thumb = '',
        from_item = COALESCE(excluded.from_item, CASE WHEN gallery_items.sentence_key = excluded.sentence_key THEN gallery_items.from_item END), updated_at = excluded.updated_at`)
      .bind(id, auth.user.id, auth.school, stage.id, sentence, key, title, read.size, parts.length, fromId, createdAt, updatedAt),
    ...parts.map((data, n) => db.prepare('INSERT INTO gallery_chunks (item_id, n, data) VALUES (?, ?, ?)').bind(id, n, data)),
  ]);
  return json({ item: { id, updatedAt } });
}

export async function handleGalleryRead(context) {
  const auth = await authorize(context, false);
  if (auth.response) return auth.response;
  const db = context.env.DB;
  const item = await db.prepare('SELECT * FROM gallery_items WHERE id = ?').bind(String(context.params.id)).first();
  if (!visibleTo(item, auth) || (!item.thumb && item.user_id !== auth.user.id)) return error('not_found', 404);
  const { results } = await db.prepare('SELECT data FROM gallery_chunks WHERE item_id = ? ORDER BY n').bind(item.id).all();
  const body = results.map(row => row.data).join('');
  return new Response(body, { status: 200, headers: {
    'Content-Type': 'text/plain; charset=us-ascii', 'Cache-Control': 'no-store', 'Content-Length': String(body.length),
    'X-Gallery-Title': encodeURIComponent(item.title), 'X-Gallery-Sentence': encodeURIComponent(item.sentence), 'X-Gallery-Updated': String(item.updated_at),
  } });
}

export async function handleGalleryThumbGet(context) {
  const auth = await authorize(context, false);
  if (auth.response) return auth.response;
  const item = await context.env.DB.prepare('SELECT school, thumb FROM gallery_items WHERE id = ?').bind(String(context.params.id)).first();
  if (!visibleTo(item, auth) || !item.thumb) return error('not_found', 404);
  const binary = atob(item.thumb);
  const bytes = new Uint8Array(binary.length);
  for (let n = 0; n < binary.length; n++) bytes[n] = binary.charCodeAt(n);
  return new Response(bytes, { status: 200, headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=86400' } });
}

export async function handleGalleryThumbPut(context) {
  const auth = await authorize(context, true);
  if (auth.response) return auth.response;
  const db = context.env.DB;
  const item = await db.prepare('SELECT id FROM gallery_items WHERE id = ? AND user_id = ?').bind(String(context.params.id), auth.user.id).first();
  if (!item) return error('not_found', 404);
  const { request } = context;
  const maxText = Math.ceil(GALLERY_LIMITS.thumbBytes / 3) * 4;
  if (Number(request.headers.get('content-length')) > maxText) return error('too_big', 413);
  const body = (await request.text()).trim();
  // "/9j/" is the base64 of the JPEG mark ff d8 ff
  if (body.length < 8 || body.length % 4 !== 0 || !body.startsWith('/9j/') || !/^[A-Za-z0-9+/]+={0,2}$/.test(body)) return error('not_jpeg', 400);
  const size = body.length / 4 * 3 - (body.endsWith('==') ? 2 : body.endsWith('=') ? 1 : 0);
  if (size > GALLERY_LIMITS.thumbBytes) return error('too_big', 413);
  await db.prepare('UPDATE gallery_items SET thumb = ? WHERE id = ?').bind(body, item.id).run();
  return json({ ok: true });
}

export async function handleGalleryDelete(context) {
  const auth = await authorize(context, true);
  if (auth.response) return auth.response;
  const db = context.env.DB;
  const item = await db.prepare('SELECT id, user_id FROM gallery_items WHERE id = ?').bind(String(context.params.id)).first();
  if (!item || (item.user_id !== auth.user.id && !auth.admin)) return error('not_found', 404);
  await db.batch([
    db.prepare('DELETE FROM gallery_chunks WHERE item_id = ?').bind(item.id),
    db.prepare('DELETE FROM gallery_items WHERE id = ?').bind(item.id),
  ]);
  return json({ ok: true });
}

export async function handleProfileGet(context) {
  const auth = await authorize(context, false);
  if (auth.response) return auth.response;
  const row = await context.env.DB.prepare('SELECT nickname FROM gallery_profiles WHERE user_id = ?').bind(auth.user.id).first();
  return json({ nickname: publicNickname(row) });
}

export async function handleProfilePut(context, { now = Date.now() } = {}) {
  const auth = await authorize(context, true);
  if (auth.response) return auth.response;
  let body = null;
  try { body = await context.request.json(); } catch { /* falls to bad_nickname */ }
  const nickname = checkNickname(body?.nickname);
  if (!nickname) return error('bad_nickname', 400);
  await context.env.DB.prepare(`INSERT INTO gallery_profiles (user_id, nickname, updated_at) VALUES (?, ?, ?)
    ON CONFLICT(user_id) DO UPDATE SET nickname = excluded.nickname, updated_at = excluded.updated_at`).bind(auth.user.id, nickname, now).run();
  return json({ nickname });
}

export async function handleProfileAdminDelete(context) {
  const auth = await authorize(context, true);
  if (auth.response) return auth.response;
  if (!auth.admin) return error('not_found', 404);
  await context.env.DB.prepare('DELETE FROM gallery_profiles WHERE user_id = ?').bind(String(context.params.userId)).run();
  return json({ ok: true });
}

// ---- counts for the research (walked / tried / compared): one per person, target and UTC day ----

const dayOf = ms => new Date(ms).toISOString().slice(0, 10);

/** True when this person had not yet counted this target today (also drops daily rows older than 7 days). */
export async function countOnce(db, { target, kind, userId, day }) {
  const limit = dayOf(Date.parse(`${day}T00:00:00Z`) - 7 * 86400000);
  await db.prepare('DELETE FROM gallery_daily WHERE day < ?').bind(limit).run();
  const res = await db.prepare('INSERT OR IGNORE INTO gallery_daily (target, kind, user_id, day) VALUES (?, ?, ?, ?)').bind(target, kind, userId, day).run();
  return res.meta.changes > 0;
}

function countHandler(kind, column) {
  return async (context, { now = Date.now() } = {}) => {
    const auth = await authorize(context, true);
    if (auth.response) return auth.response;
    const db = context.env.DB;
    const item = await db.prepare('SELECT id, user_id, school, thumb, walks, tries FROM gallery_items WHERE id = ?').bind(String(context.params.id)).first();
    if (!visibleTo(item, auth) || !item.thumb) return error('not_found', 404);
    // not counted: the owner's own work, or an admin looking at another school's work (not a student of that school)
    if (item.user_id === auth.user.id || (auth.admin && item.school !== auth.school)) return json({ counted: false, [column]: item[column] });
    const counted = await countOnce(db, { target: item.id, kind, userId: auth.user.id, day: dayOf(now) });
    if (!counted) return json({ counted: false, [column]: item[column] });
    await db.prepare(`UPDATE gallery_items SET ${column} = ${column} + 1 WHERE id = ?`).bind(item.id).run();
    return json({ counted: true, [column]: item[column] + 1 });
  };
}

export const handleGalleryWalk = countHandler('walk', 'walks');
export const handleGalleryTry = countHandler('try', 'tries');

export async function handleGalleryCompare(context, { now = Date.now() } = {}) {
  const auth = await authorize(context, true);
  if (auth.response) return auth.response;
  const db = context.env.DB;
  const key = String(context.params.key);
  const found = await db.prepare("SELECT 1 AS ok FROM gallery_items WHERE school = ? AND sentence_key = ? AND thumb <> '' LIMIT 1").bind(auth.school, key).first();
  if (!found) return error('not_found', 404);
  const counted = await countOnce(db, { target: key, kind: 'compare', userId: auth.user.id, day: dayOf(now) });
  if (counted) {
    await db.prepare(`INSERT INTO gallery_sentences (school, sentence_key, compare_opens) VALUES (?, ?, 1)
      ON CONFLICT(school, sentence_key) DO UPDATE SET compare_opens = compare_opens + 1`).bind(auth.school, key).run();
  }
  return json({ counted });
}
