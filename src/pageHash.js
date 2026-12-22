// (2026-12-22) The pages the top page opens straight from the address (a link to them can be shared):
// #guide (how to use, 2026-12-20) and #gallery (the school gallery).
const PAGES = { '#guide': 'guide', '#gallery': 'gallery' };

/** 'guide' | 'gallery' | null for a location hash. */
export const pageFromHash = hash => PAGES[hash] ?? null;
