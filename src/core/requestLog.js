// A local, text-only list of the requests the user typed, so that the words people really use can be found later
// (tools/list_unmapped_requests.mjs) and added to the feeling table. It is kept in this browser or app only (localStorage), holds nothing
// but the request text and when it was made, keeps the newest 300 distinct requests, and is never sent anywhere. A storage that is
// missing, full or refuses a write is ignored: it must never get in the way of a generation.
export const REQUEST_LOG_KEY = 'world-studio-requests-v1';
export const MAX_REQUESTS = 300;
export const MIN_LENGTH = 4, MAX_LENGTH = 600;

export function readRequestLog(storage) {
  try {
    const stored = JSON.parse(storage?.getItem(REQUEST_LOG_KEY) || 'null');
    if (stored?.version !== 1 || !Array.isArray(stored.requests)) return [];
    return stored.requests.filter(item => typeof item?.text === 'string' && typeof item.when === 'string');
  } catch { return []; }
}

export function recordRequest(storage, text, when = new Date().toISOString()) {
  const clean = typeof text === 'string' ? text.trim() : '';
  if (!storage || clean.length < MIN_LENGTH || clean.length > MAX_LENGTH) return false;
  try {
    const kept = readRequestLog(storage).filter(item => item.text !== clean);
    storage.setItem(REQUEST_LOG_KEY, JSON.stringify({ version: 1, requests: [{ text: clean, when }, ...kept].slice(0, MAX_REQUESTS) }));
    return true;
  } catch { return false; }
}

export function clearRequestLog(storage) {
  try { storage?.removeItem(REQUEST_LOG_KEY); return true; } catch { return false; }
}
