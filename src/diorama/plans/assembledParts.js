// Shared pieces of the assembled skeletons (plans/assembled.js, plans/assembledFps.js): rectangles on the 2 m grid,
// how far a floor runs, stairs, stepped bridges, lane cover and the default roles of areas.
import { stairs, crate, shade } from '../kit.js';

export const RUN = 0.4 / 0.3; // stair run per metre of rise
export const snap = v => Math.round(v / 2) * 2;
export const LIQUID = new Set(['water', 'goo']);
export const DEFAULT_ROLES = {
  free: ['広場', '市場', '家並み', '森', '花畑', '見晴らし台', '路地'],
  athletic: ['スタートの台地', '岩場', '中ほどの台地', '見晴らしの台地', '高台', '最後の台地'],
  fps: ['中庭', '倉庫', '高台', '路地'],
};
// shared painting helpers
export const rectOf = (cx, cz, w, d) => ({ x0: snap(cx - w / 2), x1: snap(cx - w / 2) + snap(w), z0: snap(cz - d / 2), z1: snap(cz - d / 2) + snap(d) });
export const centreOf = a => [(a.x0 + a.x1) / 2, (a.z0 + a.z1) / 2];
export function edgeAlong(map, x, z, ux, uz, h) {
  let d = 0;
  while (d < 40) { const c = map.get(map.ci(x + ux * (d + 0.05)), map.cj(z + uz * (d + 0.05))); if (!c || Math.abs(c.h - h) > 0.01 || LIQUID.has(c.s)) break; d += 0.05; }
  return d;
}
export function stairTo(k, theme, tx, tz, ux, uz, h0, rise, width, { guard = false } = {}) {
  const run = rise * RUN;
  k.at(tx - ux * run, h0, tz - uz * run, Math.atan2(-ux, -uz), kk => stairs(kk, { width, rise, run, color: theme.path, railColor: theme.trim, side: theme.wallDark, guard }));
}
// a wooden bridge along local +z from h0 (at -len/2) to h1 (at +len/2), walked as low steps, rails both sides
export function stepBridge(k, theme, { len, width = 3, h0, h1 }) {
  const c = theme.wood, n = Math.max(6, Math.ceil(Math.abs(h1 - h0) / 0.18), Math.ceil(len / 1.2));
  for (let i = 0; i < n; i++) {
    // Flat landings overlap both banks. The rise finishes before the high bank
    // begins, rather than leaving a last, unwalkable step inside that bank.
    const y = h0 + (h1 - h0) * Math.max(0, Math.min(1, ((i + 1) / n - 0.1) / 0.8)), z = -len / 2 + len * (i + 0.5) / n;
    k.floor([0, y - 0.15, z], [width, 0.3, len / n + 0.03], i % 2 ? c : shade(c, 0.92));
    for (const s of [-1, 1]) { k.box([s * (width / 2 + 0.08), y + 0.5, z], [0.12, 1.0, len / n + 0.02], shade(c, 0.8)); k.collider([s * (width / 2 + 0.08), y + 0.55, z], [0.16, 1.1, len / n], false); }
  }
}
// cover for a lane: a barrier, a crate stack or a block
export function cover(k, theme, rng, kind) {
  if (kind === 0) { k.solid([0, 0.55, 0], [2.4, 1.1, 0.8], theme.wall[0]); k.box([0, 0.6, 0.41], [2.2, 0.25, 0.04], theme.trim); }
  else if (kind === 1) { k.at(0, 0, 0, 0, kk => crate(kk, theme, rng, 1.3)); k.at(1.2, 0, 0.2, 0.2, kk => crate(kk, theme, rng, 1.1)); }
  else { k.solid([0, 0.75, 0], [1.6, 1.5, 1.6], theme.wall[1]); for (const y of [0.4, 1.1]) k.box([0, y, 0], [1.64, 0.18, 1.64], theme.trim); }
}

