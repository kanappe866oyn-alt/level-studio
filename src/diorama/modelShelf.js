// (2026-12-09, docs chapter 67) The model shelf: a person's own models with a label (札) saying what they are (a tree,
// a house, a rock, a street lamp, a bench), kept across stages, and used by the generator for the things of that
// kind. Plain data, so the editor, the tests and saved stages use the same code:
//   SHELF_TAGS     the labels, the words that name them and the kind used when one is placed by hand (userModels.js)
//   shelfSlots     where a piece draws a thing of a label: a GLB slot (trees, lamps, benches), a group of its own parts
//                  (a rock, a house of a row)
//   applyShelf     the shelf's models drawn in those places. Only the look changes, as 「選んだ部品の見た目にする」 does:
//                  every collider, marker and tag stays, so the walk and the checks are the same. A model is fitted to
//                  the box of the thing it stands for.
//   removeShelf    the stage's own look back (one label, or all)
//   shelfCounts    how many things of each label are drawn as a shelf model
// The models travel in the stage as data: URLs, as a hand-placed model does (saved, reopened and in the GLB export).
import DIMENSIONS from '../data/model_dimensions.json' with { type: 'json' };
import { hashString } from './rng.js';

export const SHELF_TAGS = [
  { id: 'tree', label: '木', kind: 'tree', words: /木|樹|ツリー/ },
  { id: 'house', label: '家・建物', kind: 'building', words: /家|建物|住宅|民家|ハウス/ },
  { id: 'rock', label: '岩', kind: 'rock', words: /岩|石/ },
  { id: 'lamp', label: '街灯', kind: 'prop', words: /街灯|外灯|灯籠|ランプ|電灯/ },
  { id: 'bench', label: 'ベンチ', kind: 'prop', words: /ベンチ|長椅子/ },
];
// (stage 5) two CC0 models on the shelf to try it with, from the models the app already has: a broadleaf tree from
// Quaternius' Stylized Nature MegaKit (public/vegetation-lite, docs chapter 57) and a rock from Kenney's Nature Kit
// (public/rock/6, public/licenses/model-expansion/nature.txt). Both ship in the desktop exe (kit.js MODEL_PATHS).
export const SHELF_SAMPLES = [
  { id: 'sample-tree', name: '見本の木（Quaternius・CC0）', tag: 'tree', path: 'vegetation-lite/tree16' },
  { id: 'sample-rock', name: '見本の岩（Kenney・CC0）', tag: 'rock', path: 'rock/6' },
];
export const shelfTag = id => SHELF_TAGS.find(t => t.id === id) || null;
export const SHELF_SHARES = { all: '全部', some: '半分くらい' };

const LAMPS = new Set(['prop/179', 'prop/78']);
const BENCHES = new Set(['prop/153']);
const own = path => /^(data|blob):/.test(path || '');
const r3 = v => +(+v).toFixed(3) || 0; // (no -0: a saved stage reads it back as 0)
const dimsOf = path => DIMENSIONS[`/${path}.glb`] || null;
const quarter = ry => Math.abs(Math.round((ry || 0) / (Math.PI / 2))) % 2 === 1;
const isDio = o => o?.role === 'diorama' && o.diorama && o.diorama.kind !== 'marker';
const hasTag = (o, list) => (o.diorama?.tags || []).some(t => list.includes(t));
const INDOOR = ['indoor', 'room', 'corridor', 'hall'];

// ---- where a piece draws a thing of a label ----
// A slot: { key, model: i } (a GLB slot of the piece) or { key, parts: [i...] } (own parts drawn by the model);
// with the box the model is fitted to: base middle `p` (piece frame), turn `ry`, size `w, h, d`; `fill` 'height' fills
// the box's height (a rock one may stand on), 'tree' the height with a crown up to 0.6 of it wide, 'fit' keeps the
// model's proportions inside the box (a house, a lamp, a bench).
function modelSlots(d, test) {
  const out = [];
  (d.models || []).forEach((m, i) => {
    if (m.user || m.shelf || m.bush || m.giant || own(m.path) || !test(m.path)) return;
    const dm = dimsOf(m.path);
    const k = dm ? m.h / Math.max(1e-4, dm.size[1]) : 1;
    out.push({ key: `m${i}`, model: i, p: m.p, ry: m.ry || 0, w: dm ? dm.size[0] * k : m.h * 0.8, h: m.h, d: dm ? dm.size[2] * k : m.h * 0.8, fill: 'fit' });
  });
  return out;
}
// a lamp's glowing core is a kit part beside its model: it goes with the lamp
function glowNear(d, slot) {
  const out = [];
  (d.parts || []).forEach((q, i) => { if (q.m === 'glow' && q.sw === undefined && Math.hypot(q.p[0] - slot.p[0], q.p[2] - slot.p[2]) < 0.45 && q.p[1] > slot.p[1]) out.push(i); });
  return out;
}
function rockSlots(d) {
  // the ground's own lumps (hills, ridges, cliffs) are the land, not rocks standing on it
  if (d.kind === 'terrain' || d.kind === 'ground') return [];
  const out = [];
  (d.parts || []).forEach((q, i) => {
    // (flat stones, slabs and discs drawn with the rock shape are not rocks: a rock model pressed flat looks wrong)
    if (q.g !== 'rock' || q.sw !== undefined || q.a !== undefined || Math.max(...q.s) > 6 || q.s[1] < 0.3 || q.s[1] < 0.35 * Math.max(q.s[0], q.s[2])) return;
    out.push({ key: `r${i}`, parts: [i], p: [q.p[0], q.p[1] - q.s[1] / 2, q.p[2]], ry: q.r?.[1] || 0, w: q.s[0], h: q.s[1], d: q.s[2], fill: 'height' });
  });
  return out;
}
// the houses of a piece: the bodies of its houses (box walls 2.2 m tall or more, under 14 m long) that touch each other
// are one house each; every other part of the piece standing on or round a body (a roof, a window, a door, a chimney)
// goes with the nearest one. Big slabs, plinths and paths running along a row (14 m or more) stay the piece's own.
function partBox(q) {
  const turned = q.r?.[0] || q.r?.[2], big = turned ? Math.max(...q.s) : null;
  const sx = big || (quarter(q.r?.[1]) ? q.s[2] : q.s[0]), sz = big || (quarter(q.r?.[1]) ? q.s[0] : q.s[2]);
  return { x0: q.p[0] - sx / 2, x1: q.p[0] + sx / 2, y0: q.p[1] - q.s[1] / 2, y1: q.p[1] + q.s[1] / 2, z0: q.p[2] - sz / 2, z1: q.p[2] + sz / 2 };
}
const touch = (a, b, m) => a.x0 < b.x1 + m && b.x0 < a.x1 + m && a.z0 < b.z1 + m && b.z0 < a.z1 + m;
const union = (a, b) => ({ x0: Math.min(a.x0, b.x0), x1: Math.max(a.x1, b.x1), y0: Math.min(a.y0, b.y0), y1: Math.max(a.y1, b.y1), z0: Math.min(a.z0, b.z0), z1: Math.max(a.z1, b.z1) });
const EMPTY = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity, z0: Infinity, z1: -Infinity };
function houseSlots(obj) {
  const d = obj.diorama;
  if (!(d.kind === 'building' || hasTag(obj, ['house'])) || d.floor !== undefined || d.roof || hasTag(obj, INDOOR) || Math.max(obj.size[0], obj.size[2]) > 80) return [];
  // a building one walks into (a floor to stand on above the ground) keeps its walls
  if ((d.colliders || []).some(c => c.walk && c.p[1] + c.s[1] / 2 > 1.2 && c.s[0] * c.s[2] > 6)) return [];
  const parts = d.parts || [];
  const free = parts.map((q, i) => (q.sw === undefined && q.a === undefined && q.g !== 'rock' ? i : -1)).filter(i => i >= 0);
  const box = new Map(free.map(i => [i, partBox(parts[i])]));
  const long = i => { const b = box.get(i); return Math.max(b.x1 - b.x0, b.z1 - b.z0) >= 14; };
  const bodies = free.filter(i => !long(i) && (parts[i].g === 'box' || parts[i].g === 'cyl') && parts[i].s[1] >= 2.2 && Math.min(parts[i].s[0], parts[i].s[2]) >= 0.15);
  const parent = new Map(bodies.map(i => [i, i]));
  const find = i => (parent.get(i) === i ? i : (parent.set(i, find(parent.get(i))), parent.get(i)));
  for (let a = 0; a < bodies.length; a++) for (let b = a + 1; b < bodies.length; b++) if (touch(box.get(bodies[a]), box.get(bodies[b]), 0.05)) parent.set(find(bodies[a]), find(bodies[b]));
  const houses = new Map();
  for (const i of bodies) { const r = find(i); if (!houses.has(r)) houses.set(r, { body: EMPTY, members: [] }); const h = houses.get(r); h.body = union(h.body, box.get(i)); }
  const list = [...houses.values()];
  if (!list.length) return [];
  // every other part (not a long slab) with its middle over a body, 0.8 m round it, from 0.7 m under its base: the nearest
  for (const i of free) {
    if (long(i)) continue;
    const q = parts[i];
    let best = null, bestD = Infinity;
    for (const h of list) {
      const b = h.body;
      if (q.p[0] < b.x0 - 0.8 || q.p[0] > b.x1 + 0.8 || q.p[2] < b.z0 - 0.8 || q.p[2] > b.z1 + 0.8 || q.p[1] < b.y0 - 0.7) continue;
      const dd = Math.hypot(q.p[0] - (b.x0 + b.x1) / 2, q.p[2] - (b.z0 + b.z1) / 2);
      if (dd < bestD) { bestD = dd; best = h; }
    }
    if (best) best.members.push(i);
  }
  const out = [];
  for (const h of list) {
    const b = h.members.reduce((a, i) => union(a, box.get(i)), EMPTY);
    const W = b.x1 - b.x0, D = b.z1 - b.z0;
    if (Math.min(W, D) < 3 || Math.max(W, D) > 24) continue;
    // the house faces the way its biggest wall is turned
    const wall = h.members.map(i => parts[i]).reduce((a, q) => (q.s[0] * q.s[1] * q.s[2] > a.s[0] * a.s[1] * a.s[2] ? q : a));
    const ry = Math.round((wall.r?.[1] || 0) / (Math.PI / 2)) * (Math.PI / 2);
    const [w, dd] = quarter(ry) ? [D, W] : [W, D];
    out.push({ key: `h${Math.round(b.x0 * 10)}_${Math.round(b.z0 * 10)}`, parts: h.members.sort((x, y) => x - y), p: [(b.x0 + b.x1) / 2, b.y0, (b.z0 + b.z1) / 2], ry, w, h: b.y1 - b.y0, d: dd, fill: 'fit' });
  }
  return out;
}
export function shelfSlots(obj, tag) {
  if (!isDio(obj) || obj.diorama.userModel || obj.diorama.userLook) return [];
  const d = obj.diorama;
  // a tree keeps the height of the tree it stands for; its crown may be wider than the old one (the walk meets only the
  // trunk), up to 0.6 of its height
  if (tag === 'tree') return modelSlots(d, p => /^tree\//.test(p)).map(s => ({ ...s, fill: 'tree' }));
  if (tag === 'lamp') return modelSlots(d, p => LAMPS.has(p)).map(s => ({ ...s, parts: glowNear(d, s) }));
  if (tag === 'bench') return modelSlots(d, p => BENCHES.has(p));
  if (tag === 'rock') return rockSlots(d);
  if (tag === 'house') return houseSlots(obj);
  return [];
}

// ---- the model in a slot ----
// the model's recorded height and its sideways stretch (sxz) so that it fits the slot's box
function fitted(item, slot) {
  const [mw, mh, md] = item.info.size.map(v => Math.max(1e-4, v));
  if (slot.fill === 'tree') {
    const k = slot.h / mh;
    return { h: r3(slot.h), sxz: r3(Math.min(1, Math.max(slot.w, slot.d, slot.h * 0.6) / (Math.max(mw, md) * k))) };
  }
  if (slot.fill === 'height') {
    const k = slot.h / mh;
    return { h: r3(slot.h), sxz: r3(Math.min(slot.w / (mw * k), slot.d / (md * k))) };
  }
  const k = Math.min(slot.h / mh, slot.w / mw, slot.d / md);
  return { h: r3(mh * k) };
}
function entry(item, slot) {
  const f = fitted(item, slot);
  return { path: item.url, p: slot.p.map(r3), ry: r3(slot.ry), h: f.h, ...(f.sxz && Math.abs(f.sxz - 1) > 1e-3 ? { sxz: f.sxz } : {}) };
}

// ---- the look of a whole stage ----
const ready = item => item?.url && item.info?.ok && shelfTag(item.tag);
// which slots get a model: every one, or about half (the same ones for the same stage and model)
const chosen = (obj, slot, item, share) => share !== 'some' || hashString(`${obj.id}|${slot.key}|${item.id || item.name}`) % 2 === 0;
// the piece with one label's slots drawn by the shelf's models of that label (an old shelf look of that label is put back
// first, so a second press uses the new model)
function applyToPiece(obj, tag, items, share) {
  const base = removeShelf([obj], tag)[0];
  const slots = shelfSlots(base, tag);
  if (!slots.length) return { obj: base, n: 0 };
  const d = base.diorama;
  const models = [...(d.models || [])];
  const parts = [...(d.parts || [])];
  let n = 0;
  for (const slot of slots) {
    const item = items[items.length === 1 ? 0 : hashString(`${obj.id}|${slot.key}`) % items.length];
    if (!chosen(obj, slot, item, share)) continue;
    const e = entry(item, slot);
    const hid = slot.parts || [];
    const hidWas = hid.map(i => parts[i].sw);
    const shelf = { tag, name: item.name, id: item.id || null };
    if (slot.model !== undefined) {
      // the GLB slot itself: the kit parts it stands in for stay hidden as before
      const was = models[slot.model];
      models[slot.model] = { ...e, user: true, shelf: { ...shelf, was, hid, hidWas } };
      for (const i of hid) parts[i] = { ...parts[i], sw: slot.model };
    } else {
      models.push({ ...e, user: true, shelf: { ...shelf, hid, hidWas } });
      for (const i of hid) parts[i] = { ...parts[i], sw: models.length - 1 };
    }
    n++;
  }
  if (!n) return { obj: base, n: 0 };
  return { obj: { ...base, diorama: { ...d, parts, models } }, n };
}

// The shelf's models in a stage. `items`: [{ id, name, tag, url, info }] (info from userModels.js readGlb); `tags`: the
// labels to use (all the shelf's labels when left out); `share`: 'all' or 'some'. Returns { objects, counts } where
// counts says how many things of each label were drawn as a shelf model; pieces left as they were keep their identity.
export function applyShelf(objects, items, { tags = null, share = 'all' } = {}) {
  const byTag = new Map();
  for (const it of items || []) if (ready(it) && (!tags || tags.includes(it.tag))) { if (!byTag.has(it.tag)) byTag.set(it.tag, []); byTag.get(it.tag).push(it); }
  const counts = {};
  if (!byTag.size) return { objects, counts };
  const out = objects.map(o => {
    if (!isDio(o)) return o;
    let cur = o;
    for (const [tag, list] of byTag) {
      const r = applyToPiece(cur, tag, list, share);
      cur = r.obj;
      if (r.n) counts[tag] = (counts[tag] || 0) + r.n;
    }
    return cur;
  });
  return { objects: out, counts };
}

// A piece's own look back for one label (or every label): the GLB slots get their own model again, the parts a model
// was drawn over are shown again, the models added for them are taken out.
export function removeShelf(objects, tag = null) {
  return objects.map(o => {
    const d = o?.diorama;
    if (!d?.models?.some(m => m.shelf && (!tag || m.shelf.tag === tag))) return o;
    const keep = [], remap = new Map(), back = new Map();
    d.models.forEach((m, i) => {
      if (m.shelf && (!tag || m.shelf.tag === tag)) {
        m.shelf.hid.forEach((pi, j) => back.set(pi, m.shelf.hidWas[j]));
        if (m.shelf.was) { keep.push(m.shelf.was); remap.set(i, keep.length - 1); } else remap.set(i, null);
      } else { keep.push(m); remap.set(i, keep.length - 1); }
    });
    const parts = d.parts.map((q, i) => {
      const sw = back.has(i) ? back.get(i) : q.sw;
      const next = sw === undefined ? undefined : remap.get(sw);
      if (next === q.sw && !back.has(i)) return q;
      const { sw: _old, ...rest } = q;
      void _old;
      return next === undefined || next === null ? rest : { ...rest, sw: next };
    });
    const nd = { ...d, parts };
    if (keep.length) nd.models = keep; else delete nd.models;
    return { ...o, diorama: nd };
  });
}

export function shelfCounts(objects) {
  const counts = {};
  for (const o of objects || []) for (const m of o.diorama?.models || []) {
    if (!m.shelf) continue;
    counts[m.shelf.tag] = (counts[m.shelf.tag] || 0) + 1;
  }
  return counts;
}
// how many things of a label a stage has (for 「ステージの木 12本」)
export function slotCounts(objects) {
  const counts = {};
  for (const o of objects || []) {
    const base = removeShelf([o])[0];
    for (const t of SHELF_TAGS) { const n = shelfSlots(base, t.id).length; if (n) counts[t.id] = (counts[t.id] || 0) + n; }
  }
  return counts;
}
export const countsLine = counts => SHELF_TAGS.filter(t => counts[t.id]).map(t => `${t.label} ${counts[t.id]}`).join('・');

// ---- the words for it (docs chapter 63's one sentence) ----
// 「木を全部自分の木に」「家をまとめて棚の家にして」「この岩を自分の岩に」「自分の木を元に戻して」: which label, whether every
// one in the stage, or only the chosen piece (「この」「ここ」「選んだ」 with no word for all), and whether to put the stage's
// own look back.
// Not about the shelf (no 自分の / 棚の / 取り込んだ) -> null, and the sentence goes to the edit reading as before.
const OWN = /自分の|じぶんの|棚の|取り込んだ|マイ/;
const ALL = /全部|ぜんぶ|すべて|全て|まとめて|みんな|一斉に|一度に|残らず/;
const BACK = /元に戻|もとに戻|戻して|戻す|外して|外す|やめ/;
export function readShelfWords(text = '') {
  const t = String(text || '');
  if (!OWN.test(t)) return null;
  const found = SHELF_TAGS.map(g => ({ g, at: t.search(g.words) })).filter(x => x.at >= 0).sort((a, b) => a.at - b.at)[0];
  if (!found) return null;
  const all = ALL.test(t);
  return { tag: found.g.id, all, here: !all && /この|ここ|選んだ|これ/.test(t), restore: BACK.test(t) };
}
