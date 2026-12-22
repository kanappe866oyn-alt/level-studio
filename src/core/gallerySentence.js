// (2026-12-22) The one-sentence normalisation shared by the gallery server and page:
// full-width/half-width alphanumerics and symbols are unified (NFKC) and the ends are trimmed.
export const normalizeSentence = text => String(text ?? '').normalize('NFKC').trim();
