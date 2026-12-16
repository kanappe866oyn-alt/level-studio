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
export function expireUsageAtReset(usage, setUsage, { now = Date.now(), setTimer = setTimeout, clearTimer = clearTimeout, onExpire = null } = {}) {
  if (!usage || !Number.isFinite(usage.resetAt)) return undefined;
  const expire = () => setUsage(prev => (prev === usage ? null : prev));
  const wait = usage.resetAt - now;
  if (wait <= 0) { expire(); return undefined; }
  // (2026-12-15, ch.80) `onExpire` (the usage asked again, so a registered key's lines come back) only when the timer
  // fires: a usage already stale when it arrives (a wrong clock) is never asked again in a loop
  const timer = setTimer(() => { expire(); onExpire?.(); }, Math.min(wait, 2 ** 31 - 1)); // (a browser timer holds at most about 24.8 days)
  return () => clearTimer(timer);
}

/** Why the usage already says the proxy cannot read: 'not_ready' | 'limit' | null (null also for no / stale usage).
 * (2026-12-15, ch.80) a registered key (usage.ownKey) is used first and not counted: never blocked here. */
export function proxyBlockKind(usage, now = Date.now()) {
  const u = currentUsage(usage, now);
  if (!u || u.ownKey) return null;
  if (u.ready === false) return 'not_ready';
  return Number.isFinite(u.used) && Number.isFinite(u.limit) && u.used >= u.limit ? 'limit' : null;
}

/** The proxy is asked unless its current usage says it is not ready or used up (no usage yet: asked, the server decides). */
export function proxyCanRead(usage, now = Date.now()) {
  return proxyBlockKind(usage, now) === null;
}

/** The proxy failures that are not about the sentence (the areas loop stops asking, a press may ask again). */
export const PROXY_STOP_KINDS = ['limit', 'site_limit', 'not_ready', 'signed_out'];

/** (2026-12-15, ch.80) The kept usage from a usage answer: the numbers, and the registered key ({ last4 } | null) when given. */
export function usageFrom(result) {
  return { ready: result.ready, used: result.used, limit: result.limit, resetAt: result.resetAt, ...(result.ownKey !== undefined ? { ownKey: result.ownKey } : {}) };
}

/**
 * (2026-12-15, ch.80) The kept usage after an ask answered (with an answer or an error): the numbers merged, and the
 * registered key dropped when the server says another key's path was taken (via 'owner': the key deleted elsewhere,
 * unusable, at its own limit). Without a via (the request was refused before any key) it is kept as it was.
 */
export function usageAfterAsk(prev, usage, via) {
  const next = { ...prev, ...usage };
  return typeof via === 'string' && via !== 'own' ? { ...next, ownKey: null } : next;
}

/**
 * (2026-12-15, ch.80) Why the registered key was not used for an ask: the server's ownKey ('limit' | 'invalid'), or
 * 'missing' when the page still showed a registered key (ownKeyExpected) and the owner's key path was taken; else null.
 */
export function ownKeyOutcome(result, ownKeyExpected) {
  if (typeof result?.ownKey === 'string') return result.ownKey;
  return ownKeyExpected && result?.via === 'owner' ? 'missing' : null;
}
