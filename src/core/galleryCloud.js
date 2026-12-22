// (2026-12-22) The page's client for the school gallery. On the web it talks to /api/gallery (Cloudflare Pages
// Functions); in the desktop app it goes through window.levelStudioDesktop.gallery, whose main process holds the token.
// The project travels as base64 gzip, the same as saved stages. Nothing here throws: every call ends as
// { ok: true, ... } or { ok: false, code }.
import { pack, unpack, toBase64, fromBase64 } from './stageCloud.js';

export const GALLERY_MESSAGES = {
  not_school: '大学のアカウント（Microsoft）でログインすると、同じ大学の作品が見られます。',
  no_nickname: 'ニックネームを決めてから公開してください。',
  too_many: '公開できるのは10作品までです。',
  too_big: 'この作品は大きすぎて公開できません。',
  not_found: 'この作品は公開をやめたか、消されました。',
  signed_out: 'ログインが切れました。もう一度ログインしてください。',
  bad_stage: 'この作品は開けませんでした。',
  server_full: 'ギャラリーがいっぱいです。管理者に知らせてください。',
  network: 'つながりませんでした。もう一度試してください。',
  timeout: 'つながりませんでした。もう一度試してください。',
  bad_sentence: '1文は1〜200文字で、改行や見えない文字なしにしてください。',
  bad_title: '題名は1〜60文字で、改行や見えない文字なしにしてください。',
  other: 'うまくいきませんでした。もう一度試してください。',
};
export const galleryMessageFor = code => (Object.hasOwn(GALLERY_MESSAGES, code) && code !== 'other' ? GALLERY_MESSAGES[code] : GALLERY_MESSAGES.other);

/** A copy of the project without what a gallery copy must not carry: logs, design_rationale, nature_plan, aiReview and
 * galleryOrigin (the try link of the person's own saved work). */
export function publishableProject(project) {
  const { logs, aiReview, metadata, ...rest } = project ?? {};
  void logs; void aiReview;
  if (metadata && typeof metadata === 'object') {
    const { design_rationale, nature_plan, galleryOrigin, ...keep } = metadata;
    void design_rationale; void nature_plan; void galleryOrigin;
    return { ...rest, metadata: keep };
  }
  return metadata === undefined ? rest : { ...rest, metadata };
}

const JPEG_PREFIX = 'data:image/jpeg;base64,';
const failure = code => ({ ok: false, code });
const errorCode = error => (error?.name === 'TimeoutError' || error?.name === 'AbortError' ? 'timeout' : 'network');

/** Output size and the 16:9 middle crop of a source of the given size. */
export function thumbSize(sourceWidth, sourceHeight, { width = 480, height = 270 } = {}) {
  const wanted = width / height;
  let sw = sourceWidth, sh = sourceHeight;
  if (sourceWidth / sourceHeight > wanted) sw = sourceHeight * wanted; else sh = sourceWidth / wanted;
  return { width, height, sx: (sourceWidth - sw) / 2, sy: (sourceHeight - sh) / 2, sw, sh };
}

/** Shrinks a screenshot data URL to a JPEG data URL (480x270, quality 0.8). Browser only. */
export async function thumbFromCanvasDataUrl(dataUrl, { width = 480, height = 270, quality = 0.8 } = {}) {
  const image = new Image();
  image.src = dataUrl;
  await image.decode();
  const size = thumbSize(image.naturalWidth, image.naturalHeight, { width, height });
  if (typeof OffscreenCanvas === 'function') {
    const canvas = new OffscreenCanvas(width, height);
    canvas.getContext('2d').drawImage(image, size.sx, size.sy, size.sw, size.sh, 0, 0, width, height);
    const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality });
    return `${JPEG_PREFIX}${toBase64(new Uint8Array(await blob.arrayBuffer()))}`;
  }
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  canvas.getContext('2d').drawImage(image, size.sx, size.sy, size.sw, size.sh, 0, 0, width, height);
  return canvas.toDataURL('image/jpeg', quality);
}

const listQuery = ({ cursor, sentenceKey, school, mine } = {}) => {
  const query = new URLSearchParams();
  if (mine) query.set('mine', '1');
  if (cursor) query.set('cursor', String(cursor));
  if (sentenceKey) query.set('sentence', String(sentenceKey));
  if (school) query.set('school', String(school));
  const text = query.toString();
  return text ? `?${text}` : '';
};
const COUNT_KINDS = ['walk', 'try', 'compare'];

function desktopClient(desktop) {
  const run = async fn => { try { return await fn(); } catch { return failure('network'); } };
  return {
    isDesktop: true,
    list: query => run(() => desktop.list(query ?? {})),
    open: id => run(async () => {
      const result = await desktop.open(id);
      if (!result?.ok) return result ?? failure('bad_response');
      const project = result.bytes instanceof Uint8Array ? await unpack(result.bytes) : null;
      return project === null ? failure('bad_stage') : { ok: true, project, title: result.title ?? null, sentence: result.sentence ?? null, updatedAt: result.updatedAt ?? null };
    }),
    thumbUrl: () => null,
    thumb: id => run(() => desktop.thumb(id)),
    publish: ({ stageId, title, sentence, fromItem, noSentence = false, project, thumbDataUrl }) => run(async () => {
      const packed = await pack(publishableProject(project));
      if (packed.fail) return packed.fail;
      return desktop.publish({ stageId, title, sentence, ...(noSentence ? { noSentence: true } : fromItem ? { fromItem } : {}), bytes: packed.bytes, thumbDataUrl });
    }),
    remove: id => run(() => desktop.remove(id)),
    profile: () => run(() => desktop.profile()),
    setProfile: nickname => run(() => desktop.setProfile(nickname)),
    count: (kind, target) => run(() => (COUNT_KINDS.includes(kind) ? desktop.count(kind, target) : failure('bad_request'))),
    schools: () => run(() => desktop.schools()),
  };
}

function webClient(fetchImpl, timeoutMs, longMs) {
  const path = (id, tail = '') => `/api/gallery/${encodeURIComponent(String(id))}${tail}`;
  async function call(url, init, ms, read) {
    try {
      const response = await fetchImpl(url, { credentials: 'same-origin', signal: AbortSignal.timeout(ms), ...init });
      if (response.status === 401) return failure('signed_out');
      if (!response.ok) {
        let body = null;
        try { body = await response.json(); } catch { /* not JSON */ }
        return failure(typeof body?.error === 'string' ? body.error : `http_${response.status}`);
      }
      return await read(response);
    } catch (error) { return failure(errorCode(error)); }
  }
  const asJson = pick => async response => {
    let body = null;
    try { body = await response.json(); } catch { /* falls to bad_response */ }
    return body ? { ok: true, ...pick(body) } : failure('bad_response');
  };
  const decoded = value => { try { return decodeURIComponent(value ?? '') || null; } catch { return null; } };
  return {
    isDesktop: false,
    list: query => call(`/api/gallery${listQuery(query)}`, { method: 'GET' }, timeoutMs, asJson(b => ({ school: b.school, admin: b.admin, items: b.items, next: b.next }))),
    open: id => call(path(id), { method: 'GET' }, longMs, async response => {
      let bytes = null;
      try { bytes = fromBase64(await response.text()); } catch { /* not base64: bad_stage */ }
      const project = bytes && await unpack(bytes);
      if (project === null || project === undefined) return failure('bad_stage');
      const updatedAt = Number(response.headers.get('X-Gallery-Updated'));
      return { ok: true, project, title: decoded(response.headers.get('X-Gallery-Title')), sentence: decoded(response.headers.get('X-Gallery-Sentence')), updatedAt: Number.isFinite(updatedAt) ? updatedAt : null };
    }),
    thumbUrl: item => `${path(item.id, '/thumb')}?v=${encodeURIComponent(String(item.updatedAt ?? ''))}`,
    thumb: async id => ({ ok: true, dataUrl: path(id, '/thumb') }),
    async publish({ stageId, title, sentence, fromItem, noSentence = false, project, thumbDataUrl }) {
      if (typeof thumbDataUrl !== 'string' || !thumbDataUrl.startsWith(JPEG_PREFIX)) return failure('bad_request');
      const packed = await pack(publishableProject(project));
      if (packed.fail) return packed.fail;
      const headers = {
        'Content-Type': 'text/plain; charset=us-ascii', 'X-Gallery-Stage': String(stageId),
        'X-Gallery-Title': encodeURIComponent(title), 'X-Gallery-Sentence': encodeURIComponent(sentence),
        // a work with no sentence of its own (the title stands in): never tried, never grouped
        ...(noSentence ? { 'X-Gallery-No-Sentence': '1' } : fromItem ? { 'X-Gallery-From': String(fromItem) } : {}),
      };
      const posted = await call('/api/gallery', { method: 'POST', headers, body: toBase64(packed.bytes) }, longMs, asJson(b => ({ item: b.item })));
      if (!posted.ok) return posted;
      const put = await call(path(posted.item.id, '/thumb'), { method: 'PUT', headers: { 'Content-Type': 'text/plain; charset=us-ascii' }, body: thumbDataUrl.slice(JPEG_PREFIX.length) }, timeoutMs, async () => ({ ok: true }));
      return put.ok ? posted : put;
    },
    remove: id => call(path(id), { method: 'DELETE' }, timeoutMs, async () => ({ ok: true })),
    schools: () => call('/api/gallery/schools', { method: 'GET' }, timeoutMs, asJson(b => ({ schools: Array.isArray(b.schools) ? b.schools : [] }))),
    profile: () => call('/api/gallery/profile', { method: 'GET' }, timeoutMs, asJson(b => ({ nickname: b.nickname ?? null }))),
    setProfile: nickname => call('/api/gallery/profile', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ nickname }) }, timeoutMs, asJson(b => ({ nickname: b.nickname }))),
    async count(kind, target) {
      if (!COUNT_KINDS.includes(kind)) return failure('bad_request');
      const url = kind === 'compare' ? `/api/gallery/sentence/${encodeURIComponent(String(target))}/compare` : path(target, `/${kind}`);
      return call(url, { method: 'POST' }, timeoutMs, asJson(b => ({ counted: b.counted, walks: b.walks, tries: b.tries })));
    },
  };
}

export function createGalleryCloud({ fetchImpl = globalThis.fetch?.bind(globalThis), desktop = globalThis.levelStudioDesktop?.gallery, timeoutMs = 15000, longMs = 120000 } = {}) {
  return desktop ? desktopClient(desktop) : webClient(fetchImpl, timeoutMs, longMs);
}
