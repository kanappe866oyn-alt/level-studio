// (2026-12-14, ch.79) The AI proxy: signed-in users without their own Gemini key ask through the owner's proxy-only key.
// The page sends only data (sentence, mode, selected place, scene); the prompt is built here from the generated prompt
// pack, counts are reserved in D1 first, and Google is asked one model at a time (3.5 -> 3.1). The answer text goes back
// as it is; the page reads it with its own readers. Nothing the user sent and nothing Google answered is ever logged.
import { json } from './handlers.js';
import { getUser, readSessionToken, sameOrigin } from './session.js';
import { AI_LIMITS, pacificDay, nextResetAt, reserveUser, releaseUser, reserveModel, releaseModel, userCalls, dropOld } from './aiUsage.js';
import { REVIEW_MODES, cleanScene, cleanRationale } from './reviewClean.js';
import { blueprintFromPack, editFromPack, reviewFromPack, PACK_SCHEMAS } from '../../src/diorama/aiPromptPack.js';
import { generationThinking } from '../../src/core/generationThinking.js';
import { secretReady, loadKey, keyInfo } from './userKeys.js';

export { AI_LIMITS };

const BLUEPRINT_MODES = ['auto', 'fps', 'free', 'athletic'];
// Caps in characters (code points), except READ_BYTES.
const CAPS = { blueprint: 1000, edit: 80, selected: 60, unitHint: 40, review: 150000 };
const READ_BYTES = 600000;
const TIMEOUTS = { blueprint: 8000, edit: 6000, review: 30000 };
const GOOGLE = 'https://generativelanguage.googleapis.com/v1beta/models';

// (2026-12-14, ch.79) True when s has more than cap code points. A huge string is never spread: a UTF-16 length
// within the cap is within it in code points, and one over twice the cap is over it in code points too.
const overCap = (s, cap) => s.length > cap && (s.length > 2 * cap || [...s].length > cap);
const isPlainObject = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const error = (code, status, usage, extra) => json(usage ? { error: code, usage, ...extra } : { error: code }, status);
// (2026-12-15, ch.80) Google statuses that mean the registered key itself is unusable (deleted, wrong, not allowed)
const KEY_REJECTED = [400, 401, 403];

/**
 * (2026-12-15, ch.80) The registered key ({ key } | { invalid: true } | null), or null when it cannot be looked up
 * (e.g. the 0004 migration not applied yet): the owner path as before. Only a fixed line is logged.
 */
async function registeredKey(db, secret, userId) {
  try {
    return await loadKey(db, secret, userId);
  } catch {
    console.warn('ai proxy: registered key lookup failed');
    return null;
  }
}

async function usageOf(db, userId, day, now) {
  return { used: await userCalls(db, userId, day), limit: AI_LIMITS.perUser, resetAt: nextResetAt(now) };
}

/** Signed-in user, or a ready 401 / 403 response. Cookie posts must come from this site itself. */
async function authorize(context, now, write) {
  const user = await getUser(context, now);
  if (!user) return { response: error('signed_out', 401) };
  if (write && readSessionToken(context.request)?.via === 'cookie' && !sameOrigin(context.request)) return { response: error('bad_origin', 403) };
  return { user };
}

/** The JSON body, or { error }. The declared size is checked before reading, the real size after. */
async function readBody(request) {
  if (Number(request.headers.get('content-length')) > READ_BYTES) return { error: 'too_big' };
  let text;
  try { text = await request.text(); } catch { return { error: 'bad_request' }; }
  if (text.length > READ_BYTES) return { error: 'too_big' };
  try { return { body: JSON.parse(text) }; } catch { return { error: 'bad_request' }; }
}

const optionalText = (value, cap) => {
  if (value === undefined || value === null) return { text: '' };
  if (typeof value !== 'string') return { error: 'bad_request' };
  return overCap(value, cap) ? { error: 'too_big' } : { text: value };
};

/** Checks the request and builds the prompt: { kind, prompt, generationConfig } or { error }. */
function buildRequest(body) {
  if (!isPlainObject(body)) return { error: 'bad_request' };
  const { kind } = body;
  if (kind === 'blueprint') {
    if (typeof body.text !== 'string' || !body.text.trim() || !BLUEPRINT_MODES.includes(body.mode)) return { error: 'bad_request' };
    if (overCap(body.text, CAPS.blueprint)) return { error: 'too_big' };
    return { kind, prompt: blueprintFromPack(body.text, body.mode), generationConfig: jsonConfig(PACK_SCHEMAS.blueprint) };
  }
  if (kind === 'edit') {
    if (typeof body.text !== 'string' || !body.text.trim()) return { error: 'bad_request' };
    if (overCap(body.text, CAPS.edit)) return { error: 'too_big' };
    const selected = optionalText(body.selected, CAPS.selected);
    if (selected.error) return selected;
    const unitHint = optionalText(body.unitHint, CAPS.unitHint);
    if (unitHint.error) return unitHint;
    return { kind, prompt: editFromPack(body.text, { selected: selected.text, unitHint: unitHint.text }), generationConfig: jsonConfig(PACK_SCHEMAS.edit) };
  }
  if (kind === 'review') {
    if (!REVIEW_MODES.includes(body.mode) || !isPlainObject(body.rationale) || typeof body.scene !== 'string') return { error: 'bad_request' };
    // (2026-12-14, ch.79) the cap is on what was sent, before cleaning
    if (overCap(JSON.stringify(body.rationale) + body.scene, CAPS.review)) return { error: 'too_big' };
    const rationale = cleanRationale(body.rationale);
    if (rationale.error) return rationale;
    const scene = cleanScene(body.scene);
    if (scene.error) return scene;
    // review config depends on the model (thinking), so it is built per call
    return { kind, prompt: reviewFromPack({ mode: body.mode, rationaleJson: rationale.json, sceneJson: scene.json }), reviewConfig: true };
  }
  return { error: 'bad_request' };
}

function jsonConfig(responseSchema) {
  return { temperature: 0.3, maxOutputTokens: 2048, responseMimeType: 'application/json', responseSchema };
}

function configFor(built, model) {
  if (!built.reviewConfig) return built.generationConfig;
  return { ...generationThinking(model), temperature: 0.2, responseMimeType: 'application/json', responseSchema: PACK_SCHEMAS.review };
}

/** The answer text, or '' when Google answered without usable text (blocked, cut off, no candidates). */
function answerText(data) {
  const candidate = data?.candidates?.[0];
  if (!candidate) return '';
  if (candidate.finishReason && candidate.finishReason !== 'STOP') return '';
  const parts = candidate.content?.parts;
  if (!Array.isArray(parts)) return '';
  return parts.map(part => (typeof part?.text === 'string' ? part.text : '')).join('');
}

/**
 * One Google call. Returns { text } | { refused: true } | { timeout: true } | { failed: true, status? }.
 * Only the kind, model and status are ever logged (never the key, the prompt or the answer).
 */
async function callGoogle({ fetchImpl, key, model, kind, prompt, generationConfig, deadline }) {
  const left = deadline - Date.now();
  if (left <= 0) return { timeout: true };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), left);
  try {
    const res = await fetchImpl(`${GOOGLE}/${model}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig }),
      signal: controller.signal,
    });
    if (res.status === 429 || res.status === 503) {
      console.warn('ai proxy refused', kind, model, res.status);
      return { refused: true };
    }
    if (!res.ok) {
      console.warn('ai proxy failed', kind, model, res.status);
      return { failed: true, status: res.status };
    }
    const text = answerText(await res.json());
    if (!text) {
      console.warn('ai proxy empty answer', kind, model, res.status);
      return { failed: true };
    }
    return { text };
  } catch {
    if (controller.signal.aborted) {
      console.warn('ai proxy timeout', kind, model);
      return { timeout: true };
    }
    console.warn('ai proxy failed', kind, model, 'no response');
    return { failed: true };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * (2026-12-15, ch.80) The person's registered key, 3.5 -> 3.1, counted nowhere. Returns { text, model } |
 * { timeout: true } | { failed: true } | { ownKey: 'limit' | 'invalid' } (then the owner key is tried).
 */
async function askOwn({ fetchImpl, key, built, deadline }) {
  for (const model of AI_LIMITS.models) {
    if (Date.now() >= deadline) return { timeout: true };
    const result = await callGoogle({ fetchImpl, key, model, kind: built.kind, prompt: built.prompt, generationConfig: configFor(built, model), deadline });
    if (result.text !== undefined) return { text: result.text, model };
    if (result.timeout) return { timeout: true };
    if (result.failed) return KEY_REJECTED.includes(result.status) ? { ownKey: 'invalid' } : { failed: true };
  }
  return { ownKey: 'limit' };
}

export async function handleAsk(context, { now = Date.now(), fetchImpl = fetch, timeouts = TIMEOUTS } = {}) {
  const auth = await authorize(context, now, true);
  if (auth.response) return auth.response;
  const { env, request } = context;
  const db = env.DB;
  const userId = auth.user.id;
  // (2026-12-14, ch.79) one day for the whole call: a refund after LA midnight still goes back to the day it was taken from
  const day = pacificDay(now);
  const usage = () => usageOf(db, userId, day, now);

  const read = await readBody(request);
  if (read.error) return error(read.error, read.error === 'too_big' ? 413 : 400, await usage());
  const built = buildRequest(read.body);
  if (built.error) return error(built.error, built.error === 'too_big' ? 413 : 400, await usage());

  // (2026-12-14, ch.79) one deadline across both models; (2026-12-15, ch.80) and across both keys (not extended)
  const deadline = Date.now() + timeouts[built.kind];

  // (2026-12-15, ch.80) the registered key first, only when the secret is usable; nothing is counted on this path
  let ownKey;
  const secret = env.USER_KEY_SECRET;
  if (await secretReady(secret)) {
    const own = await registeredKey(db, secret, userId);
    if (own?.invalid) ownKey = 'invalid';
    else if (own) {
      const result = await askOwn({ fetchImpl, key: own.key, built, deadline });
      if (result.text !== undefined) return json({ text: result.text, model: result.model, via: 'own', usage: await usage() });
      // timeout: no time left for the owner key; other failures may come from the request itself
      // (errors say which key's path they came from: via, as answers do)
      if (result.timeout) return error('ai_timeout', 504, await usage(), { via: 'own' });
      if (result.failed) return error('ai_failed', 502, await usage(), { via: 'own' });
      ownKey = result.ownKey;
    }
  }
  const extra = { via: 'owner', ...(ownKey ? { ownKey } : {}) };
  const fail = async (code, status) => error(code, status, await usage(), extra);

  // the owner key, as in ch.79
  const key = env.GEMINI_PROXY_KEY;
  if (!key) return fail('not_ready', 503);

  await dropOld(db, now);
  if (await reserveUser(db, userId, day, AI_LIMITS.perUser) === null) return fail('user_limit', 429);

  let refused = false;
  for (const model of AI_LIMITS.models) {
    if (Date.now() >= deadline) return fail('ai_timeout', 504);
    if (await reserveModel(db, model, day, AI_LIMITS.perModel[model]) === null) continue;
    const result = await callGoogle({ fetchImpl, key, model, kind: built.kind, prompt: built.prompt, generationConfig: configFor(built, model), deadline });
    if (result.text !== undefined) return json({ text: result.text, model, ...extra, usage: await usage() });
    if (result.timeout) return fail('ai_timeout', 504);
    if (result.failed) return fail('ai_failed', 502);
    // Google refused without answering: this model's count goes back, the next model is tried
    await releaseModel(db, model, day);
    refused = true;
  }
  await releaseUser(db, userId, day);
  return refused ? fail('ai_busy', 502) : fail('site_limit', 429);
}

export async function handleUsage(context, { now = Date.now() } = {}) {
  const auth = await authorize(context, now, false);
  if (auth.response) return auth.response;
  const day = pacificDay(now);
  // (2026-12-14, ch.79) old days' counts are dropped here too, so they go even when no one asks the AI
  await dropOld(context.env.DB, now);
  // (2026-12-15, ch.80) the registered key shows as last4 only, and only when handleAsk would really use it
  // (secret usable and the row decrypts); otherwise null, as those asks are counted
  const secret = context.env.USER_KEY_SECRET;
  const usable = await secretReady(secret) && (await registeredKey(context.env.DB, secret, auth.user.id))?.key;
  const info = usable ? await keyInfo(context.env.DB, auth.user.id) : null;
  return json({ ready: !!context.env.GEMINI_PROXY_KEY, ...(await usageOf(context.env.DB, auth.user.id, day, now)), ownKey: info ? { last4: info.last4 } : null });
}
