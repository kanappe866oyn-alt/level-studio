// (2026-12-13, ch.78) The page's client for saving stages to the account. On the web it talks to /api/stages
// (Cloudflare Pages Functions); in the desktop app it goes through window.levelStudioDesktop.stages, whose
// main process holds the token. The page gzips the project itself and the server never opens it. On the web the
// gzip travels as base64 text both ways (the server stores text chunks; D1 handles BLOBs slowly inside a Worker).
// Nothing here throws: every call ends as { ok: true, ... } or { ok: false, code }.
import ASSETS from '../assets.json' with { type: 'json' };
import { validateProjectImport } from './projectImport.js';

/** Same numbers as functions/_lib/stages.js (the browser bundle cannot import functions/). */
export const STAGE_LIMITS = { count: 30, bytes: 20971520, title: 60 };

/** The trimmed title, or null when it is not 1-60 characters of plain text. Same rule as the server's checkTitle. */
export function checkTitle(raw) {
  if (typeof raw !== 'string') return null;
  const title = raw.trim();
  const length = [...title].length;
  if (length < 1 || length > STAGE_LIMITS.title || /[\p{Cc}\p{Zl}\p{Zp}]/u.test(title)) return null;
  return title;
}

/** First line of the sentence, trimmed and cut to 60 code points. */
export function defaultTitle(inputText) {
  const first = String(inputText ?? '').split(/\r\n|\r|\n/).map(line => line.trim()).find(Boolean) || '';
  return [...first].slice(0, STAGE_LIMITS.title).join('').trim() || '無題の作品';
}

export function formatBytes(n) {
  const mb = n / 1048576;
  if (mb >= 1) return `${Math.round(mb * 10) / 10}MB`;
  return `${n > 0 ? Math.max(1, Math.round(n / 1024)) : 0}KB`;
}

export function formatSavedAt(ms, now = Date.now()) {
  void now;
  const d = new Date(ms);
  const two = value => String(value).padStart(2, '0');
  return `${d.getMonth() + 1}月${d.getDate()}日 ${two(d.getHours())}:${two(d.getMinutes())}`;
}

const MESSAGES = {
  too_many: '保存できる作品は30個までです。いらない作品を消してから保存してください。',
  too_big: 'この作品は大きすぎて保存できません（1人20MBまで）。いらない作品を消すか、「保存」でJSONファイルに残してください。',
  server_full: '今はサーバーがいっぱいで保存できません。「保存」でJSONファイルに残してください。',
  signed_out: 'ログインが切れました。もう一度ログインしてください。作業中の作品はそのまま残っています。',
  newer_on_server: 'この作品は、別の場所でもっと新しく保存されています。上書きしますか？',
  bad_title: '名前は1〜60文字で、改行などは使えません。',
  not_found: 'この作品は見つかりませんでした。消されたかもしれません。',
  bad_stage: 'この作品は開けませんでした。',
};
const OTHER_MESSAGE = '今は保存できません。時間をおいて試してください。作業中の作品はそのまま残っています。';
export const messageFor = code => (Object.hasOwn(MESSAGES, code) ? MESSAGES[code] : OTHER_MESSAGE);

/** 「使っている量：2MB / 20MB（3個 / 30個）」 */
export function usageText(usage) {
  const count = Number(usage?.count) || 0, bytes = Number(usage?.bytes) || 0;
  return `使っている量：${formatBytes(bytes)} / ${formatBytes(STAGE_LIMITS.bytes)}（${count}個 / ${STAGE_LIMITS.count}個）`;
}

export const deleteConfirmText = title => `「${title}」を消します。元に戻せません。`;

/** The saved stage 「サーバーに保存」 overwrites: only the one this very work was opened from or saved as, by this account. */
export function cloudSaveTarget(cloudLink, documentId, userId) {
  return cloudLink && cloudLink.documentId === documentId && cloudLink.userId === userId ? cloudLink : null;
}

/** Checks an opened stage the way a JSON file is checked, before the workspace is touched. Never throws. */
export function prepareCloudOpen(project) {
  try {
    const { objects, unknownRoles } = validateProjectImport(project, ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG);
    return { ok: true, project, objects, unknownRoles };
  } catch {
    return { ok: false, code: 'bad_stage' };
  }
}

async function collect(stream) {
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
async function gzip(text) {
  return collect(new Blob([text]).stream().pipeThrough(new CompressionStream('gzip')));
}
async function gunzip(bytes) {
  return collect(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')));
}

/** Standard base64 (with = padding) of the bytes, in 0x8000-byte pieces so 20 MB never overflows the stack. */
export function toBase64(bytes) {
  if (typeof bytes.toBase64 === 'function') return bytes.toBase64();
  let text = '';
  for (let at = 0; at < bytes.length; at += 0x8000) text += String.fromCharCode.apply(null, bytes.subarray(at, at + 0x8000));
  return btoa(text);
}

/** The bytes of a base64 text; throws when it is not valid base64. */
export function fromBase64(text) {
  if (typeof Uint8Array.fromBase64 === 'function') return Uint8Array.fromBase64(text);
  const binary = atob(text);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

const failure = code => ({ ok: false, code });
const errorCode = error => (error?.name === 'TimeoutError' || error?.name === 'AbortError' ? 'timeout' : 'network');

/** Turns the bytes of a saved stage into the project object, or null. */
export async function unpack(bytes) {
  try { return JSON.parse(new TextDecoder().decode(await gunzip(bytes))); } catch { return null; }
}

/** Gzipped project bytes, or a failure when it is too big or cannot be written. */
export async function pack(project) {
  let bytes;
  try { bytes = await gzip(JSON.stringify(project)); } catch { return { fail: failure('bad_request') }; }
  if (bytes.length > STAGE_LIMITS.bytes) return { fail: failure('too_big') };
  return { bytes };
}

/** Checks done before anything is sent. Returns { fail } or { title, bytes }. */
async function prepareSave({ id, title, base, project }) {
  const clean = checkTitle(title);
  if (!clean) return { fail: failure('bad_title') };
  if (id && (base === undefined || base === null)) return { fail: failure('bad_request') };
  return { title: clean, ...(await pack(project)) };
}

function desktopClient(desktop) {
  const run = async fn => { try { return await fn(); } catch { return failure('network'); } };
  return {
    isDesktop: true,
    list: () => run(() => desktop.list()),
    save: ({ id, title, base, project }) => run(async () => {
      const ready = await prepareSave({ id, title, base, project });
      if (ready.fail) return ready.fail;
      return desktop.save({ ...(id ? { id, base } : {}), title: ready.title, bytes: ready.bytes });
    }),
    open: id => run(async () => {
      const result = await desktop.open(id);
      if (!result?.ok) return result ?? failure('bad_response');
      const project = await unpack(result.bytes);
      return project === null ? failure('bad_stage') : { ok: true, project, title: result.title, updatedAt: result.updatedAt };
    }),
    rename: (id, title) => run(async () => (checkTitle(title) ? desktop.rename(id, checkTitle(title)) : failure('bad_title'))),
    remove: id => run(() => desktop.remove(id)),
  };
}

function webClient(fetchImpl, timeoutMs, longMs) {
  const path = id => `/api/stages/${encodeURIComponent(String(id))}`;
  /** One request. `read` turns an ok response into the result. */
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
  return {
    isDesktop: false,
    list: () => call('/api/stages', { method: 'GET' }, timeoutMs, asJson(b => ({ stages: b.stages, usage: b.usage, limits: b.limits }))),
    async save({ id, title, base, project }) {
      const ready = await prepareSave({ id, title, base, project });
      if (ready.fail) return ready.fail;
      const headers = { 'Content-Type': 'text/plain; charset=us-ascii', 'X-Stage-Title': encodeURIComponent(ready.title), ...(id ? { 'X-Stage-Base': String(base) } : {}) };
      return call(id ? path(id) : '/api/stages', { method: id ? 'PUT' : 'POST', headers, body: toBase64(ready.bytes) }, longMs, asJson(b => ({ stage: b.stage })));
    },
    open: id => call(path(id), { method: 'GET' }, longMs, async response => {
      let bytes = null;
      try { bytes = fromBase64(await response.text()); } catch { /* not base64: bad_stage */ }
      const project = bytes && await unpack(bytes);
      if (project === null) return failure('bad_stage');
      let title = null;
      try { title = decodeURIComponent(response.headers.get('X-Stage-Title') ?? '') || null; } catch { /* keep null */ }
      const updatedAt = Number(response.headers.get('X-Stage-Updated'));
      return { ok: true, project, title, updatedAt: Number.isFinite(updatedAt) ? updatedAt : null };
    }),
    async rename(id, title) {
      const clean = checkTitle(title);
      if (!clean) return failure('bad_title');
      return call(path(id), { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: clean }) }, timeoutMs, asJson(b => ({ stage: b.stage })));
    },
    remove: id => call(path(id), { method: 'DELETE' }, timeoutMs, async () => ({ ok: true })),
  };
}

export function createStageCloud({ fetchImpl = globalThis.fetch?.bind(globalThis), desktop = globalThis.levelStudioDesktop?.stages, timeoutMs = 15000, longMs = 120000 } = {}) {
  return desktop ? desktopClient(desktop) : webClient(fetchImpl, timeoutMs, longMs);
}
