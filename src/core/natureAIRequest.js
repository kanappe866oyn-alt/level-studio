import { abortable, abortableDelay } from './abortable.js';
import { readGenerationJSON } from './generationErrors.js';

export const NATURE_AI_STEP_TIMEOUT_MS = 110_000;
export const REFERENCE_READING_TIMEOUT_MS = 180_000;
// The provider answers 503/504 when it is overloaded, and the same request usually succeeds a few seconds later. Resending it twice
// (inside the step's own deadline, and never after a cancel) saves a minute-long generation from failing on one busy moment.
// Other failures (a bad request, a refused key, a quota, a malformed answer) are not retried.
export const TRANSIENT_STATUSES = new Set([503, 504]);
export const TRANSIENT_RETRY_DELAYS_MS = [2000, 5000];
export const NATURE_AI_STEPS = {
  reading: '参考画像と指示の読み取り',
  planning: '自然地形の設計',
  drafting: '要求に沿った配置と修正',
  reviewing: '最終配置と指示・参考画像の照合',
  spatial: '立体マップの設計',
};

// Bound each request without displaying or persisting raw model output.
export async function requestNatureJSON({ model, parts, signal, step, onCall = null, onProgress = () => {}, retryDelaysMs = TRANSIENT_RETRY_DELAYS_MS, timeoutMs = step === 'reading' ? REFERENCE_READING_TIMEOUT_MS : NATURE_AI_STEP_TIMEOUT_MS }) {
  signal.throwIfAborted();
  if (!Object.hasOwn(NATURE_AI_STEPS, step)) throw new Error('生成段階の指定が不正です。');
  const controller = new AbortController();
  const cancel = () => controller.abort(signal.reason);
  signal.addEventListener('abort', cancel, { once: true });
  const timer = setTimeout(() => {
    const error = new Error('AI generation step timed out');
    error.code = 'AI_STEP_TIMEOUT';
    error.step = step;
    error.timeoutMs = timeoutMs;
    controller.abort(error);
  }, timeoutMs);
  const started = Date.now();
  const progressTimer = setInterval(() => {
    if (!controller.signal.aborted) onProgress(`${NATURE_AI_STEPS[step]}の応答を待っています（${Math.floor((Date.now() - started) / 1000)}秒経過）。キャンセルできます。`);
  }, 30000);
  try {
    let result;
    for (let attempt = 0; ; attempt++) {
      try { onCall?.(); result = await abortable(() => model.generateContent(parts, { signal: controller.signal }), controller.signal); break; }
      catch (error) {
        const status = Number(error?.status ?? error?.code);
        if (!TRANSIENT_STATUSES.has(status) || attempt >= retryDelaysMs.length || controller.signal.aborted) throw error;
        onProgress(`${NATURE_AI_STEPS[step]}で提供元が混み合っています（${status}）。${Math.round(retryDelaysMs[attempt] / 1000)}秒後にもう一度送ります。`);
        await abortableDelay(retryDelaysMs[attempt], controller.signal);
      }
    }
    controller.signal.throwIfAborted();
    // Development builds only, in memory only: how a response ended, even when it is then rejected.
    if (import.meta.env?.DEV && typeof window !== 'undefined') {
      let text = '';
      try { text = result.response.text(); } catch { /* blocked or empty */ }
      (window.__aiRaw ||= []).push({ step, finish: result.response?.candidates?.[0]?.finishReason, usage: result.response?.usageMetadata, length: text.length, head: text.slice(0, 400), tail: text.slice(-400) });
    }
    onProgress(`${NATURE_AI_STEPS[step]}の応答を受信しました。内容を検証しています。`);
    controller.signal.throwIfAborted();
    return readGenerationJSON(result.response);
  } catch (error) {
    if (error instanceof Error) error.natureStep = step;
    throw error;
  } finally {
    clearTimeout(timer);
    clearInterval(progressTimer);
    signal.removeEventListener('abort', cancel);
  }
}
