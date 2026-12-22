// (2026-12-22, ch.94) Share links: anyone signed in makes a link to a copy of one of their saved stages; anyone who has the
// link walks it without signing in. Never listed anywhere, never counted for the research (that is the school gallery).
// The copy is made by the page (publishableProject: no logs, no design notes), as for the gallery; the server stores the
// base64 gzip text in chunks and never opens it. The owner stops a link (DELETE); a stopped link is gone at once.
import { json } from './handlers.js';
import { getUser, readSessionToken, sameOrigin } from './session.js';
import { checkTitle, readBody, splitChunks } from './stages.js';

/** D1 holds 500 MB: saved stages 300 MB, the school gallery 60 MB, share links 40 MB (gzip bytes). */
export const SHARE_LIMITS = { perUser: 10, siteBytes: 40 * 1024 * 1024 };

const error = (code, status) => json({ error: code }, status);
const HIDDEN = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u;
const titleHeader = request => {
  try {
    const title = checkTitle(decodeURIComponent(request.headers.get('x-share-title') ?? ''));
    return title && !HIDDEN.test(title) ? title : null;
  } catch { return null; }
};
const publicLink = row => ({ id: row.id, stageId: row.stage_id, title: row.title, bytes: row.bytes, createdAt: row.created_at, updatedAt: row.updated_at });

async function authorize(context, write) {
  const user = await getUser(context);
  if (!user) return { response: error('signed_out', 401) };
  if (write && readSessionToken(context.request)?.via === 'cookie' && !sameOrigin(context.request)) return { response: error('bad_origin', 403) };
  return { user };
}

/** GET /api/share — the caller's own links. */
export async function handleShareList(context) {
  const auth = await authorize(context, false);
  if (auth.response) return auth.response;
  const { results } = await context.env.DB.prepare('SELECT * FROM share_links WHERE user_id = ? ORDER BY created_at DESC').bind(auth.user.id).all();
  return json({ links: results.map(publicLink) });
}

/** POST /api/share — make (or refresh, keeping the same link) the link of one own saved stage. Headers X-Share-Stage,
 * X-Share-Title; body = base64 gzip of the copy. */
export async function handleShareCreate(context, { now = Date.now() } = {}) {
  const auth = await authorize(context, true);
  if (auth.response) return auth.response;
  const { request } = context;
  const db = context.env.DB;
  const stageId = request.headers.get('x-share-stage') ?? '';
  const stage = stageId ? await db.prepare('SELECT id FROM stages WHERE id = ? AND user_id = ?').bind(stageId, auth.user.id).first() : null;
  if (!stage) return error('not_found', 404);
  const title = titleHeader(request);
  if (!title) return error('bad_title', 400);
  const read = await readBody(request);
  if (read.response) return read.response;
  const old = await db.prepare('SELECT id, bytes, created_at, updated_at FROM share_links WHERE user_id = ? AND stage_id = ?').bind(auth.user.id, stage.id).first();
  if (!old) {
    const mine = await db.prepare('SELECT COUNT(*) AS n FROM share_links WHERE user_id = ?').bind(auth.user.id).first();
    if (mine.n >= SHARE_LIMITS.perUser) return error('too_many', 413);
  }
  const site = await db.prepare('SELECT COALESCE(SUM(bytes), 0) AS bytes FROM share_links').first();
  if (site.bytes - (old?.bytes ?? 0) + read.size > SHARE_LIMITS.siteBytes) return error('server_full', 507);
  const id = old?.id ?? crypto.randomUUID();
  const updatedAt = Math.max(now, (old?.updated_at ?? 0) + 1);
  const parts = splitChunks(read.body);
  try {
    await db.batch([
      db.prepare('DELETE FROM share_chunks WHERE link_id = ?').bind(id),
      db.prepare(`INSERT INTO share_links (id, user_id, stage_id, title, bytes, chunks, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET title = excluded.title, bytes = excluded.bytes, chunks = excluded.chunks, updated_at = excluded.updated_at`)
        .bind(id, auth.user.id, stage.id, title, read.size, parts.length, old?.created_at ?? now, updatedAt),
      ...parts.map((data, n) => db.prepare('INSERT INTO share_chunks (link_id, n, data) VALUES (?, ?, ?)').bind(id, n, data)),
    ]);
  } catch (err) {
    // two first links of the same stage at once: the other one won; it is the link
    if (!/UNIQUE constraint failed/i.test(String(err?.message ?? err))) throw err;
    return error('busy', 409);
  }
  return json({ link: { id, stageId: stage.id, title, updatedAt } });
}

/** GET /api/share/:id — anyone: the copy (base64 gzip text) with its title. Never cached, so a stopped link stops. */
export async function handleShareRead(context) {
  const db = context.env.DB;
  const id = String(context.params.id ?? '');
  const link = /^[0-9a-f-]{36}$/.test(id) ? await db.prepare('SELECT id, title, updated_at FROM share_links WHERE id = ?').bind(id).first() : null;
  if (!link) return error('not_found', 404);
  const { results } = await db.prepare('SELECT data FROM share_chunks WHERE link_id = ? ORDER BY n').bind(link.id).all();
  const body = results.map(row => row.data).join('');
  return new Response(body, { status: 200, headers: {
    'Content-Type': 'text/plain; charset=us-ascii', 'Cache-Control': 'no-store', 'Content-Length': String(body.length), 'X-Robots-Tag': 'noindex',
    'X-Share-Title': encodeURIComponent(link.title), 'X-Share-Updated': String(link.updated_at),
  } });
}

/** DELETE /api/share/:id — the owner stops the link. */
export async function handleShareDelete(context) {
  const auth = await authorize(context, true);
  if (auth.response) return auth.response;
  const db = context.env.DB;
  const link = await db.prepare('SELECT id FROM share_links WHERE id = ? AND user_id = ?').bind(String(context.params.id), auth.user.id).first();
  if (!link) return error('not_found', 404);
  await db.batch([
    db.prepare('DELETE FROM share_chunks WHERE link_id = ?').bind(link.id),
    db.prepare('DELETE FROM share_links WHERE id = ?').bind(link.id),
  ]);
  return json({ ok: true });
}
