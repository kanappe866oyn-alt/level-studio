// (2026-12-14, ch.79) Which way an AI reading goes (spec 5-1): the person's own key first (as before, not counted),
// else the proxy when signed in, else the local reading. AI settings on 「ローカル」, the card's AI switch off, or a
// tool asking for the local reading never use the proxy.

/** 'own' | 'proxy' | 'local' */
export function chooseAIRoute({ aiMode, apiKey, signedIn, useAI = true, localReading = false }) {
  if (aiMode !== 'gemini' || !useAI || localReading) return 'local';
  if (apiKey?.trim()) return 'own';
  return signedIn ? 'proxy' : 'local';
}

/** The usage, or null once its day is over (resetAt passed): a used-up or not-ready day says nothing about the next. */
export function currentUsage(usage, now = Date.now()) {
  if (!usage) return null;
  return Number.isFinite(usage.resetAt) && usage.resetAt <= now ? null : usage;
}

/**
 * (2026-12-14, ch.79) Drops the kept usage when its day ends: at once if resetAt has passed, else by a timer at resetAt.
 * Returns the effect's cleanup (clears the timer). setUsage is React's setter; a usage replaced meanwhile is kept.
 */
export function expireUsageAtReset(usage, setUsage, { now = Date.now(), setTimer = setTimeout, clearTimer = clearTimeout } = {}) {
  if (!usage || !Number.isFinite(usage.resetAt)) return undefined;
  const expire = () => setUsage(prev => (prev === usage ? null : prev));
  const wait = usage.resetAt - now;
  if (wait <= 0) { expire(); return undefined; }
  const timer = setTimer(expire, Math.min(wait, 2 ** 31 - 1)); // (a browser timer holds at most about 24.8 days)
  return () => clearTimer(timer);
}

/** Why the usage already says the proxy cannot read: 'not_ready' | 'limit' | null (null also for no / stale usage). */
export function proxyBlockKind(usage, now = Date.now()) {
  const u = currentUsage(usage, now);
  if (!u) return null;
  if (u.ready === false) return 'not_ready';
  return Number.isFinite(u.used) && Number.isFinite(u.limit) && u.used >= u.limit ? 'limit' : null;
}

/** The proxy is asked unless its current usage says it is not ready or used up (no usage yet: asked, the server decides). */
export function proxyCanRead(usage, now = Date.now()) {
  return proxyBlockKind(usage, now) === null;
}

/** The proxy failures that are not about the sentence (the areas loop stops asking, a press may ask again). */
export const PROXY_STOP_KINDS = ['limit', 'site_limit', 'not_ready', 'signed_out'];
