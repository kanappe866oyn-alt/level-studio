// (2026-12-14, ch.79) The page's client for the AI proxy. On the web it talks to /api/ai/ask and /api/ai/usage
// (Cloudflare Pages Functions); in the desktop app it goes through window.levelStudioDesktop.ai, whose main
// process holds the token. The page sends only data (sentence, mode, selected place, cleaned scene) and gets the
// raw answer text back; reading it is the caller's job. Nothing here throws: every call ends as
// { ok: true, ... } or { ok: false, code, usage? }.

/** Server time limit per kind + 1000 ms (functions/_lib/aiProxy.js: blueprint 8000, edit 6000, review 30000). */
export const AI_WAIT_MS = { blueprint: 9000, edit: 7000, review: 31000, usage: 15000 };

const failure = (code, usage, fields) => ({ ok: false, code, ...(usage ? { usage } : {}), ...fields });

/** The fields of an answer that say which key was used: via ('own' | 'owner') and ownKey ('limit' | 'invalid'), when present. */
const keyFields = body => ({
  ...(typeof body?.via === 'string' ? { via: body.via } : {}),
  ...(typeof body?.ownKey === 'string' ? { ownKey: body.ownKey } : {}),
});

/** An error response body → { ok: false, code, usage?, via?, ownKey? }; the server's `error` code passes through. */
function failureFrom(status, body) {
  const code = typeof body?.error === 'string' ? body.error : `http_${status}`;
  return failure(code, body?.usage && typeof body.usage === 'object' ? body.usage : undefined, keyFields(body));
}

/** Runs `work` (given a signal) for at most `ms`, also stopping at once when `signal` aborts. Resolves to a result, never throws. */
async function guarded(work, ms, signal) {
  if (signal?.aborted) return failure('aborted');
  const controller = new AbortController();
  let timer, onAbort;
  const stop = new Promise(resolve => {
    timer = setTimeout(() => resolve(failure('timeout')), ms);
    onAbort = () => resolve(failure('aborted'));
    signal?.addEventListener('abort', onAbort, { once: true });
  });
  try {
    const result = await Promise.race([work(controller.signal).catch(() => failure('network')), stop]);
    return result;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
    controller.abort();
  }
}

function webClient(fetchImpl, wait) {
  async function call(url, init, ms, signal, read) {
    return guarded(async inner => {
      const response = await fetchImpl(url, { credentials: 'same-origin', signal: inner, ...init });
      if (response.status === 401) return failure('signed_out');
      let body = null;
      try { body = await response.json(); } catch { /* not JSON */ }
      if (!response.ok) return failureFrom(response.status, body);
      return body ? read(body) : failure('bad_response');
    }, ms, signal);
  }
  return {
    ask: (request, { signal } = {}) => call('/api/ai/ask', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(request),
    }, wait[request?.kind] ?? wait.review, signal, body => (typeof body.text === 'string'
      ? { ok: true, text: body.text, model: body.model, usage: body.usage, ...keyFields(body) }
      : failure('bad_response'))),
    usage: () => call('/api/ai/usage', { method: 'GET' }, wait.usage, undefined, body => ({ ok: true, ready: body.ready, used: body.used, limit: body.limit, resetAt: body.resetAt, ...(body.ownKey !== undefined ? { ownKey: body.ownKey } : {}) })),
  };
}

function desktopClient(desktop, wait) {
  // An AbortSignal cannot cross the Electron bridge: the main process holds the deadline, the page only stops waiting.
  const via = (run, signal) => guarded(async () => {
    const result = await run();
    return result && typeof result === 'object' && typeof result.ok === 'boolean' ? result : failure('bad_response');
  }, wait.review + 5000, signal);
  return {
    ask: (request, { signal } = {}) => via(() => desktop.ask(request), signal),
    usage: () => via(() => desktop.usage(), undefined),
  };
}

export function createAIProxy({ fetchImpl = globalThis.fetch?.bind(globalThis), desktop = globalThis.levelStudioDesktop?.ai, waitMs = AI_WAIT_MS } = {}) {
  return desktop ? desktopClient(desktop, waitMs) : webClient(fetchImpl, waitMs);
}
