// (2026-12-13, ch.78) Saving stages to an account. The files under functions/api/stages/ are one-line entry points
// into these. The body is the base64 text of gzip made by the page; the server checks size and the gzip mark, cuts the
// text into chunks, and never decodes or opens it. (D1 inside a Worker turns BLOB params and results into number arrays,
// about 125 ms CPU per MB against a ~10 ms free-plan budget; plain strings cost almost nothing.)
import { json } from './handlers.js';
import { getUser, readSessionToken, sameOrigin } from './session.js';

// bytes / siteBytes are gzip bytes (stored base64 is 4/3 of that: 300 MB -> about 400 MB, under D1's 500 MB per database);
// chunk is in base64 characters.
export const LIMITS = { count: 30, bytes: 20971520, siteBytes: 300 * 1024 * 1024, chunk: 1000000, title: 60 };
/** Largest body accepted, in base64 characters. */
const MAX_TEXT = Math.ceil(LIMITS.bytes / 3) * 4;

const error = (code, status) => json({ error: code }, status);
const publicStage = row => ({ id: row.id, title: row.title, bytes: row.bytes, createdAt: row.created_at, updatedAt: row.updated_at });

/** The trimmed title, or null when it is not 1-60 characters of plain text. */
export function checkTitle(raw) {
  if (typeof raw !== 'string') return null;
  const title = raw.trim();
  const length = [...title].length;
  if (length < 1 || length > LIMITS.title || /[\p{Cc}\p{Zl}\p{Zp}]/u.test(title)) return null;
  return title;
}

/** Signed-in user, or a ready 401 / 403 response. Cookie writes must come from this site itself. */
async function authorize(context, write) {
  const user = await getUser(context);
  if (!user) return { response: error('signed_out', 401) };
  if (write && readSessionToken(context.request)?.via === 'cookie' && !sameOrigin(context.request)) return { response: error('bad_origin', 403) };
  return { user };
}

const titleHeader = request => {
  try { return checkTitle(decodeURIComponent(request.headers.get('x-stage-title') ?? '')); } catch { return null; }
};

const findStage = (db, id, userId) => db.prepare('SELECT * FROM stages WHERE id = ? AND user_id = ?').bind(String(id), userId).first();

/** Gzip bytes held by a base64 text (length checked to be a multiple of 4 already). */
const gzipSize = text => text.length / 4 * 3 - (text.endsWith('==') ? 2 : text.endsWith('=') ? 1 : 0);

/** Cuts a base64 text into chunks of LIMITS.chunk characters (shared with the school gallery). */
export function splitChunks(body) {
  const parts = [];
  for (let at = 0; at < body.length; at += LIMITS.chunk) parts.push(body.slice(at, at + LIMITS.chunk));
  return parts;
}

/** Reads the base64 gzip body. Returns { body, size } (size in gzip bytes) or { response }. No regex over the whole body. */
export async function readBody(request) {
  // (ch.78) refuse before reading when the declared size is already too big
  if (Number(request.headers.get('content-length')) > MAX_TEXT) return { response: error('too_big', 413) };
  const body = await request.text();
  // "H4sI" is the base64 of the gzip mark 1f 8b 08
  if (body.length < 4 || body.length % 4 !== 0 || !body.startsWith('H4sI')) return { response: error('not_gzip', 400) };
  const size = gzipSize(body);
  if (size > LIMITS.bytes) return { response: error('too_big', 413) };
  return { body, size };
}

async function usageOf(db, userId) {
  const row = await db.prepare('SELECT COUNT(*) AS n, COALESCE(SUM(bytes), 0) AS bytes FROM stages WHERE user_id = ?').bind(userId).first();
  return { count: row.n, bytes: row.bytes };
}

/** Limit check just before saving. `old` is the stage being replaced, if any. */
async function checkLimits(db, userId, size, old) {
  const mine = await usageOf(db, userId);
  if (!old && mine.count >= LIMITS.count) return error('too_many', 413);
  const grow = size - (old ? old.bytes : 0);
  if (mine.bytes + grow > LIMITS.bytes) return error('too_big', 413);
  if (grow > 0) {
    const site = await db.prepare('SELECT COALESCE(SUM(bytes), 0) AS bytes FROM stages').first();
    if (site.bytes + grow > LIMITS.siteBytes) return error('server_full', 507);
  }
  return null;
}

/** One batch: drop old chunks, upsert the stage row, insert the new chunks (pieces of the base64 text). */
async function save(db, { id, userId, title, body, size, createdAt, updatedAt }) {
  const parts = splitChunks(body);
  await db.batch([
    db.prepare('DELETE FROM stage_chunks WHERE stage_id = ?').bind(id),
    db.prepare(`INSERT INTO stages (id, user_id, title, bytes, chunks, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET title = excluded.title, bytes = excluded.bytes, chunks = excluded.chunks, updated_at = excluded.updated_at`)
      .bind(id, userId, title, size, parts.length, createdAt, updatedAt),
    ...parts.map((data, n) => db.prepare('INSERT INTO stage_chunks (stage_id, n, data) VALUES (?, ?, ?)').bind(id, n, data)),
  ]);
  return { id, title, bytes: size, createdAt, updatedAt };
}

export async function handleList(context) {
  const auth = await authorize(context, false);
  if (auth.response) return auth.response;
  const { results } = await context.env.DB.prepare('SELECT * FROM stages WHERE user_id = ? ORDER BY updated_at DESC, created_at DESC').bind(auth.user.id).all();
  const stages = results.map(publicStage);
  return json({ stages, usage: { count: stages.length, bytes: stages.reduce((sum, s) => sum + s.bytes, 0) }, limits: { count: LIMITS.count, bytes: LIMITS.bytes } });
}

export async function handleCreate(context, { now = Date.now() } = {}) {
  const auth = await authorize(context, true);
  if (auth.response) return auth.response;
  const title = titleHeader(context.request);
  if (!title) return error('bad_title', 400);
  const read = await readBody(context.request);
  if (read.response) return read.response;
  const db = context.env.DB;
  const refused = await checkLimits(db, auth.user.id, read.size, null);
  if (refused) return refused;
  const stage = await save(db, { id: crypto.randomUUID(), userId: auth.user.id, title, body: read.body, size: read.size, createdAt: now, updatedAt: now });
  return json({ stage });
}

export async function handleRead(context) {
  const auth = await authorize(context, false);
  if (auth.response) return auth.response;
  const db = context.env.DB;
  const stage = await findStage(db, context.params.id, auth.user.id);
  if (!stage) return error('not_found', 404);
  const { results } = await db.prepare('SELECT data FROM stage_chunks WHERE stage_id = ? ORDER BY n').bind(stage.id).all();
  // (ch.78) the chunks are TEXT: joined back in order they are the same base64 the page sent
  const body = results.map(row => row.data).join('');
  return new Response(body, { status: 200, headers: {
    'Content-Type': 'text/plain; charset=us-ascii', 'Cache-Control': 'no-store', 'Content-Length': String(body.length),
    'X-Stage-Title': encodeURIComponent(stage.title), 'X-Stage-Updated': String(stage.updated_at),
  } });
}

export async function handleReplace(context, { now = Date.now() } = {}) {
  const auth = await authorize(context, true);
  if (auth.response) return auth.response;
  const db = context.env.DB;
  const old = await findStage(db, context.params.id, auth.user.id);
  if (!old) return error('not_found', 404);
  const title = titleHeader(context.request);
  if (!title) return error('bad_title', 400);
  const base = context.request.headers.get('x-stage-base');
  if (base === null) return error('bad_request', 400);
  if (base !== 'force' && Number(base) !== old.updated_at) return error('newer_on_server', 409);
  const read = await readBody(context.request);
  if (read.response) return read.response;
  const refused = await checkLimits(db, auth.user.id, read.size, old);
  if (refused) return refused;
  // (ch.78) never let updatedAt stand still, so the next save can tell it changed
  const stage = await save(db, { id: old.id, userId: auth.user.id, title, body: read.body, size: read.size, createdAt: old.created_at, updatedAt: Math.max(now, old.updated_at + 1) });
  return json({ stage });
}

export async function handleRename(context) {
  const auth = await authorize(context, true);
  if (auth.response) return auth.response;
  const db = context.env.DB;
  const old = await findStage(db, context.params.id, auth.user.id);
  if (!old) return error('not_found', 404);
  let body = null;
  try { body = await context.request.json(); } catch { /* falls to bad_title */ }
  const title = checkTitle(body?.title);
  if (!title) return error('bad_title', 400);
  // (ch.78) renaming leaves updatedAt alone: it marks the content, so a rename never causes a false conflict
  await db.prepare('UPDATE stages SET title = ? WHERE id = ? AND user_id = ?').bind(title, old.id, auth.user.id).run();
  return json({ stage: publicStage({ ...old, title }) });
}

export async function handleDelete(context) {
  const auth = await authorize(context, true);
  if (auth.response) return auth.response;
  const db = context.env.DB;
  const old = await findStage(db, context.params.id, auth.user.id);
  if (!old) return error('not_found', 404);
  await db.batch([
    db.prepare('DELETE FROM stage_chunks WHERE stage_id = ?').bind(old.id),
    db.prepare('DELETE FROM stages WHERE id = ? AND user_id = ?').bind(old.id, auth.user.id),
    // (ch.94) a deleted stage's share link stops too
    db.prepare('DELETE FROM share_chunks WHERE link_id IN (SELECT id FROM share_links WHERE user_id = ? AND stage_id = ?)').bind(auth.user.id, old.id),
    db.prepare('DELETE FROM share_links WHERE user_id = ? AND stage_id = ?').bind(auth.user.id, old.id),
  ]);
  return json({ ok: true });
}
