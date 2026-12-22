// (2026-12-22) Focus back to the button that opened the school gallery when it closes. A page drawn again meanwhile (the
// top page) is found by data-gallery-opener.

/** Focuses `saved` when it is still on the page and shown, else the first shown [data-gallery-opener]. → the element or null. */
export function focusOpener(saved, doc = globalThis.document) {
  const shown = element => !!element && element.isConnected !== false && typeof element.focus === 'function' && (element.getClientRects?.().length ?? 1) > 0;
  const target = shown(saved) ? saved : [...(doc?.querySelectorAll?.('[data-gallery-opener]') ?? [])].find(shown) ?? null;
  target?.focus({ preventScroll: true });
  return target;
}
