// A stage is a list of named pieces. Each piece is one editor object (select, move, rotate, delete),
// holding its own parts, colliders and animations in coordinates relative to its centre.
import { Kit } from './kit.js';
import { createRng, hashString } from './rng.js';
import { tagsForPiece } from './tags.js';
import { pieceDisplayName } from './pieceNames.js';

// Each piece draws its random choices from its own stream (seed + name + variation), so one piece can be
// rebuilt as another variation without changing any other piece ("この部分を別案に").
export function createStage(theme, rng, { seed = 0, variations = {}, mode = null, hazardousWater = false } = {}) {
  const pieces = [];
  let current = rng;
  const proxy = {};
  for (const key of ['next', 'range', 'int', 'pick', 'chance', 'shuffle', 'fork']) proxy[key] = (...args) => current[key](...args);
  return {
    theme,
    rng: proxy,
    pieces,
    // the random stream a piece of this name draws from (used to lay out details shared between several pieces
    // exactly as one piece of that name would have)
    streamFor(name) { return createRng(hashString(`${seed}|${name}|${variations[name] || 0}`)); },
    piece(name, kind, fn, meta = {}) {
      // (2026-11-23) `meta.streamName`: a piece renamed later keeps the random stream of its old name (same details)
      const stream = meta.streamName || name;
      const own = createRng(hashString(`${seed}|${stream}|${variations[name] ?? variations[stream] ?? 0}`));
      const k = new Kit(theme, own);
      k.mode = mode;
      k.hazardousWater = hazardousWater;
      k.courseWater = this.courseWater;
      const previous = current;
      current = own;
      try { fn(k); } finally { current = previous; }
      if (!k.parts.length && !k.markers.length) return null;
      const p = { name, kind, parts: k.parts, colliders: k.colliders, anims: k.anims, hazards: k.hazards, markers: k.markers, models: k.models, tags: [...k.tags], meta };
      pieces.push(p);
      return p;
    },
  };
}

const r3 = v => Math.round(v * 1000) / 1000;

function boundsOf(piece) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  const add = (p, s, ry = 0) => {
    const c = Math.abs(Math.cos(ry)), sn = Math.abs(Math.sin(ry));
    const hx = (s[0] * c + s[2] * sn) / 2, hz = (s[0] * sn + s[2] * c) / 2, hy = s[1] / 2;
    const h = [hx, hy, hz];
    for (let a = 0; a < 3; a++) { min[a] = Math.min(min[a], p[a] - h[a]); max[a] = Math.max(max[a], p[a] + h[a]); }
  };
  for (const part of piece.parts) {
    const big = part.g === 'torus' || part.r[0] || part.r[2] ? Math.max(...part.s) : null;
    add(part.p, big ? [big, big, big] : part.s, big ? 0 : part.r[1]);
  }
  for (const c of piece.colliders) add(c.p, c.s, c.ry);
  // volumes that used to belong to this piece and now stand as their own pieces (buildings split off the terrain):
  // the piece keeps the same bounds, so its reference point and every stored offset stay exactly as they were
  for (const k of piece.meta.keepBounds || []) add(k.p, k.s, 0);
  if (!Number.isFinite(min[0])) for (const m of piece.markers) add(m.p, [1, 1, 1]);
  return { min, max };
}

const shift = (p, c) => [r3(p[0] - c[0]), r3(p[1] - c[1]), r3(p[2] - c[2])];

// Turn the stage into editor objects. Markers (spawn, checkpoint, goal) become ordinary marker objects so the
// existing test-play progress (checkpoints, goal arrival, respawn) works unchanged.
export function stageToObjects(stage, { stageId, title }) {
  const objects = [];
  let n = 0;
  const shownNames = new Map();
  for (const piece of stage.pieces) {
    const b = boundsOf(piece);
    if (piece.parts.length) {
      const shown=pieceDisplayName(piece.name,piece.meta.label), count=(shownNames.get(shown)||0)+1;
      shownNames.set(shown,count);
      // pieces that replace terrain cells (buildings on the 2 m grid) keep their reference point on a quarter-metre
      // grid: binary-exact, so centre + offset gives back the exact cell edges the checks and sightlines rely on
      const snap = piece.meta.snapCenter;
      const center = [0, 1, 2].map(a => snap ? Math.round((b.min[a] + b.max[a]) / 2 / snap) * snap : r3((b.min[a] + b.max[a]) / 2));
      const size = [0, 1, 2].map(a => r3(Math.max(0.2, b.max[a] - b.min[a])));
      objects.push({
        id: `dio_${stageId}_${n++}`,
        name: count===1?shown:`${shown}（${count}本目）`,
        role: 'diorama',
        type: 'diorama',
        pos: center,
        rot: [0, 0, 0],
        size,
        color: null,
        diorama: {
          stage: stageId,
          kind: piece.kind,
          title: pieceDisplayName(piece.meta.label || piece.name),
          sourceName: piece.name,
          parts: piece.parts.map(p => ({ ...p, p: shift(p.p, center), s: p.s.map(r3), r: p.r.map(r3) })),
          colliders: piece.colliders.map(c => ({ ...c, p: shift(c.p, center), s: c.s.map(r3), ry: r3(c.ry) })),
          anims: piece.anims.map(a => ({ ...a, ...(a.center ? { center: shift(a.center, center) } : {}) })),
          hazards: piece.hazards.map(h => ({ ...h, p: shift(h.p, center), s: h.s.map(r3), ...(Number.isFinite(h.bottomY) ? {bottomY:r3(h.bottomY-center[1])} : {}) })),
          ...(piece.models?.length ? { models: piece.models.map(m => ({ ...m, p: shift(m.p, center), ry: r3(m.ry), h: r3(m.h) })) } : {}),
          ...(piece.meta.env ? { env: piece.meta.env } : {}),
          // (2026-12-04, docs chapter 61 stage 2) the storey of a piece of a building with upper floors (1 = the first floor up)
          ...(piece.meta.floor !== undefined ? { floor: piece.meta.floor } : {}),
          // (stage 3) the roof of a building one walks into (the editor's 「見る階」 takes it off)
          ...(piece.meta.roof ? { roof: true } : {}),
          // (2026-12-09, docs chapter 69) the roof deck one walks out on (屋上: the top level of 「見る階」), and the name of what
          // a roof piece is when it is not a building's roof (a cave's rock ceiling)
          ...(piece.meta.deck ? { deck: true } : {}),
          ...(piece.meta.roofName ? { roofName: piece.meta.roofName } : {}),
          // (2026-12-10, docs chapter 71) the height the editor cuts the picture at when this roof is taken off (a cave)
          ...(Number.isFinite(piece.meta.cutAt) ? { cutAt: piece.meta.cutAt } : {}),
          // the cut face drawn only in that view (the editor hides it otherwise; no collider)
          ...(piece.meta.cutCap ? { cutCap: true } : {}),
          // what this piece is (tags.js): read by the request check, never by the renderer or the walk
          ...(() => { const tags = tagsForPiece(piece, stage.theme); return tags.length ? { tags } : {}; })(),
        },
      });
    }
    for (const m of piece.markers) {
      objects.push({
        id: `dio_${stageId}_${n++}`,
        name: pieceDisplayName(m.name || (m.role === 'spawn' ? 'スタート' : m.role === 'goal' ? 'ゴール' : '休憩地点')),
        role: m.role,
        type: 'box',
        pos: [r3(m.p[0]), r3(m.p[1] + 0.1), r3(m.p[2])],
        size: [1.2, 0.2, 1.2],
        rot: [0, 0, 0],
        color: m.role === 'spawn' ? '#00ffff' : m.role === 'goal' ? '#ffd700' : '#1e90ff',
        diorama: { stage: stageId, kind: 'marker', title: title || '' },
      });
    }
  }
  return objects;
}
