// (2026-12-22) School gallery: the page asks the main process, which holds the sign-in token and talks to
// <server>/api/gallery. The token never reaches the page. Every call ends as { ok: true, ... } or { ok: false, code }.
// The page hands gzip bytes and a JPEG data URL; on the wire the project is base64 text, made and read here with Buffer.
import { withDeadline } from './accountFlow.mjs';

const TIMED_OUT = Symbol('timed out');
const JPEG_PREFIX = 'data:image/jpeg;base64,';

export function createGalleryFlow({ server, fetch: rawFetch, token, shortMs = 15000, longMs = 120000 }) {
  /** One request. `read` turns an ok response into the result. `ms` is the time limit for the whole call, body included. */
  async function call(path, init, ms, read) {
    const bearer = await token();
    if (!bearer) return { ok: false, code: 'signed_out' };
    const run = async () => {
      const response = await rawFetch(`${server}/api/gallery${path}`, { ...init, headers: { ...init.headers, Authorization: `Bearer ${bearer}` }, signal: AbortSignal.timeout(ms) });
      if (response.status === 401) return { ok: false, code: 'signed_out' };
      if (!response.ok) {
        const body = await response.json().catch(() => null);
        return { ok: false, code: typeof body?.error === 'string' ? body.error : `http_${response.status}` };
      }
      return read(response);
    };
    try {
      const result = await withDeadline(run, ms, TIMED_OUT);
      return result === TIMED_OUT ? { ok: false, code: 'timeout' } : result;
    } catch (error) {
      return { ok: false, code: error?.name === 'TimeoutError' || error?.name === 'AbortError' ? 'timeout' : 'network' };
    }
  }
  const asJson = pick => async response => {
    const body = await response.json().catch(() => null);
    return body ? { ok: true, ...pick(body) } : { ok: false, code: 'bad_response' };
  };
  const id = value => encodeURIComponent(String(value));
  const decoded = value => { try { return decodeURIComponent(value ?? '') || null; } catch { return null; } };

  return {
    list: ({ cursor, sentenceKey, school, mine } = {}) => {
      const query = new URLSearchParams();
      if (mine) query.set('mine', '1');
      if (cursor) query.set('cursor', String(cursor));
      if (sentenceKey) query.set('sentence', String(sentenceKey));
      if (school) query.set('school', String(school));
      const text = query.toString();
      return call(text ? `?${text}` : '', { method: 'GET' }, shortMs, asJson(b => ({ school: b.school, admin: b.admin, items: b.items, next: b.next })));
    },
    open: itemId => call(`/${id(itemId)}`, { method: 'GET' }, longMs, async response => {
      const bytes = new Uint8Array(Buffer.from(await response.text(), 'base64'));
      const updatedAt = Number(response.headers.get('X-Gallery-Updated'));
      return { ok: true, bytes, title: decoded(response.headers.get('X-Gallery-Title')), sentence: decoded(response.headers.get('X-Gallery-Sentence')), updatedAt: Number.isFinite(updatedAt) ? updatedAt : null };
    }),
    thumb: itemId => call(`/${id(itemId)}/thumb`, { method: 'GET' }, shortMs, async response => ({ ok: true, dataUrl: `${JPEG_PREFIX}${Buffer.from(await response.arrayBuffer()).toString('base64')}` })),
    async publish({ stageId, title, sentence, fromItem, noSentence = false, bytes, thumbDataUrl } = {}) {
      if (typeof stageId !== 'string' || typeof title !== 'string' || typeof sentence !== 'string' || !(bytes instanceof Uint8Array) || typeof thumbDataUrl !== 'string' || !thumbDataUrl.startsWith(JPEG_PREFIX)) return { ok: false, code: 'bad_request' };
      const posted = await call('', {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain; charset=us-ascii', 'X-Gallery-Stage': stageId, 'X-Gallery-Title': encodeURIComponent(title), 'X-Gallery-Sentence': encodeURIComponent(sentence),
          // a work with no sentence of its own (the title stands in): never tried, never grouped
          ...(noSentence === true ? { 'X-Gallery-No-Sentence': '1' } : fromItem ? { 'X-Gallery-From': String(fromItem) } : {}) },
        body: Buffer.from(bytes).toString('base64'),
      }, longMs, asJson(b => ({ item: b.item })));
      if (!posted.ok) return posted;
      const put = await call(`/${id(posted.item.id)}/thumb`, { method: 'PUT', headers: { 'Content-Type': 'text/plain; charset=us-ascii' }, body: thumbDataUrl.slice(JPEG_PREFIX.length) }, shortMs, async () => ({ ok: true }));
      return put.ok ? posted : put;
    },
    remove: itemId => call(`/${id(itemId)}`, { method: 'DELETE' }, shortMs, async () => ({ ok: true })),
    schools: () => call('/schools', { method: 'GET' }, shortMs, asJson(b => ({ schools: Array.isArray(b.schools) ? b.schools : [] }))),
    profile: () => call('/profile', { method: 'GET' }, shortMs, asJson(b => ({ nickname: b.nickname ?? null }))),
    setProfile: nickname => call('/profile', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ nickname }) }, shortMs, asJson(b => ({ nickname: b.nickname }))),
    count(kind, target) {
      if (kind === 'compare') return call(`/sentence/${id(target)}/compare`, { method: 'POST' }, shortMs, asJson(b => ({ counted: b.counted })));
      if (kind === 'walk' || kind === 'try') return call(`/${id(target)}/${kind}`, { method: 'POST' }, shortMs, asJson(b => ({ counted: b.counted, walks: b.walks, tries: b.tries })));
      return Promise.resolve({ ok: false, code: 'bad_request' });
    },
  };
}
