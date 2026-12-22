// (2026-12-22) The one-sentence normalisation shared by the gallery server and page:
// full-width/half-width alphanumerics and symbols are unified (NFKC) and the ends are trimmed.
export const normalizeSentence = text => String(text ?? '').normalize('NFKC').trim();

/** (2026-12-22) The try link a project file keeps (metadata.galleryOrigin), checked: { itemId, sentenceKey, sentence } or null.
 * It ties the person's own saved work to the gallery work 「この1文で作ってみる」 started from. */
export function galleryOriginFrom(metadata) {
  const origin = metadata?.galleryOrigin;
  if (!origin || typeof origin !== 'object' || typeof origin.itemId !== 'string' || !origin.itemId || origin.itemId.length > 100 || typeof origin.sentence !== 'string') return null;
  return { itemId: origin.itemId, sentenceKey: typeof origin.sentenceKey === 'string' ? origin.sentenceKey.slice(0, 100) : null, sentence: origin.sentence.slice(0, 400) };
}
