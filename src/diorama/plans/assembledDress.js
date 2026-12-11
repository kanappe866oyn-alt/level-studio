// (2026-11-21, docs chapter 45, stage 1) The parts an assembled FPS field is dressed with, by world. The types draw on
// these kinds of things (warehouses, tanks and containers in a factory; columns and broken walls in ruins; house rows
// in a town; rock outcrops and groves outside), so the assembled field uses the same kinds, chosen per world:
//   blockFill  fills a rectangle between the lanes with something solid (a player never walks into it): a building,
//              a warehouse, a tank yard, a container stack, a ruined wall block, a rock outcrop, a walled grove
//   laneCover  cover for the open squares (four kinds per world)
//   squareProp a small prop for a square's corner (lamps, barrels, urns, torches, crates...)
//   hall       a roof on four pillars with an open middle (吹き抜け) over an open square
// Every piece is built at the local origin, filling x in [-w/2, w/2], z in [-d/2, d/2]. Colliders: solid (walk false)
// for what must block, so the walk and the sight lines see them as walls.
import { blockBuilding, building, crate, barrel, rockLump, tree, lamp, shade, planter, marketStall } from '../kit.js';
import { containers, school } from '../kitMore.js';
import { ruinColumns, constructionSite } from '../kitExpand.js';
import { stoneLantern, train } from '../kitParts.js';
import { dockCrane } from './fpsField.js';
import { PLACES } from '../placeWords.js';

const INDUSTRIAL = new Set(['canyon_dam', 'scifi_station', 'volcano_forge', 'toy_factory']);
const RUINS = new Set(['jungle_ruins', 'medieval_castle', 'haunted', 'ruined_park']);
const NATURE = new Set(['snow_fortress', 'forest_village', 'grassland']);
// a world's group: what its fills, cover and props are made of
export function worldGroup(theme) {
  const family=theme.family||theme.id;
  if (INDUSTRIAL.has(family) || ['bunker', 'forge', 'scifi'].includes(theme.building)) return 'industrial';
  if (RUINS.has(family) || theme.building === 'stone') return 'ruins';
  if (NATURE.has(family)) return 'nature';
  return 'town';
}
export const GROUP_NAMES = { industrial: '工場', ruins: '遺跡', nature: '野外', town: '街' };
// the fills a group draws from (a press may favour one, see assembledFps.js)
export const FILLS = {
  industrial: ['warehouse', 'tanks', 'containers', 'warehouse', 'pipes'],
  ruins: ['ruinWall', 'columns', 'ruinWall', 'grove', 'outcrop'],
  nature: ['outcrop', 'grove', 'hut', 'outcrop'],
  town: ['houses', 'houses', 'block', 'grove', 'market'],
};
export const FILL_NAMES = { warehouse: '倉庫', tanks: 'タンク', containers: 'コンテナ', pipes: '配管の棚', ruinWall: '崩れた壁', columns: '柱の列', grove: '木立', outcrop: '岩場', hut: '小屋', houses: '家並み', block: 'ビル', market: '屋台の囲い', wall: '塀', quayCrane: '岸壁のクレーン', railYard: '線路と電車', platform: '駅のホーム', schoolBlock: '校舎', graves: '墓地', site: '工事現場の鉄骨', alleyHouses: '路地の家並み' };

// (2026-11-22, docs chapter 46, stage 1) the parts a field is dressed with: the world's group (above), with the places
// the request names (placeWords.js: 港 -> quay cranes, containers, cargo; 駅 -> rails and a platform; 市場 -> stalls ...)
// added first. A place word never brings a part its world cannot make: only the kinds below, in the world's colours.
export function dressFor(group, places = []) {
  const P = places.map(id => PLACES[id]).filter(Boolean);
  const placeFills = P.flatMap(p => p.fills || []), placeCover = P.flatMap(p => p.cover || []), placeProps = P.flatMap(p => p.props || []);
  return {
    places: places.filter(id => PLACES[id]),
    // the place's fills most of the time, the world's in between (a harbour in a desert town is still a desert town)
    fills: placeFills.length ? [...placeFills, ...placeFills, ...FILLS[group]] : FILLS[group],
    placeFills,
    cover: [...new Set([...placeCover, ...COVER_KINDS[group]])],
    placeCover: [...new Set(placeCover)],
    props: [...new Set(placeProps)],
  };
}

const wallC = theme => theme.wall?.[1] || theme.wall?.[0] || '#9a948a';
const stoneC = (theme, rng) => rng.pick(theme.rock || ['#9a948a']);

// a solid rectangle: the floor under a fill is never walked
function solidBase(k, w, d, h, color) { k.solid([0, h / 2, 0], [w, h, d], color); }

// maxH: near the middle line a fill stays low, so the landmark there is seen across the field
export function blockFill(k, theme, rng, kind, w, d, maxH = 6.5) {
  const H = Math.min(maxH, rng.range(4, 6.5));
  const low = maxH < 4;
  // a thin strip (one cell): a wall the right height for its world
  if (Math.min(w, d) < 3.9) kind = 'wall';
  if (kind === 'wall') {
    const c = kind === 'wall' && theme.base === 'snow' ? '#eef3f6' : wallC(theme);
    solidBase(k, w, d, 2.2, c);
    k.box([0, 2.25, 0], [w + 0.1, 0.12, d + 0.1], shade(c, 0.75));
    return;
  }
  if (kind === 'warehouse' || kind === 'block') {
    blockBuilding(k, theme, rng, { w: w - 0.2, d: d - 0.2, h: kind === 'block' ? H + 1.5 : H, color: kind === 'block' ? shade(wallC(theme), rng.range(0.9, 1.15)) : shade(theme.metal || wallC(theme), 1.15) });
    if (kind === 'warehouse') for (let x = -w / 2 + 1.5; x < w / 2 - 1; x += 3) k.box([x, H + 0.5, 0], [0.18, 0.9, d - 0.8], shade(theme.metal || '#888', 0.8));
    return;
  }
  // (ch.46) the houses that line a request's narrow alleys (路地) are the town's house rows
  if (kind === 'alleyHouses') kind = 'houses';
  if (kind === 'houses') {
    // a row of houses along the long side, each its own height, on one solid base
    solidBase(k, w, d, 2.4, shade(wallC(theme), 0.9));
    const along = w >= d, L = along ? w : d, n = Math.max(1, Math.round(L / 6));
    for (let i = 0; i < n; i++) {
      const c = -L / 2 + L * (i + 0.5) / n;
      const [x, z] = along ? [c, 0] : [0, c];
      k.at(x, 0, z, along ? 0 : Math.PI / 2, kk => building(kk, theme, rng, { w: Math.min(L / n - 0.3, 6.5), d: Math.min(along ? d : w, 6) - 0.4, floors: low ? 1 : rng.pick([1, 2, 2, 3]) }));
    }
    return;
  }
  if (kind === 'tanks') {
    solidBase(k, w, d, 0.8, shade(theme.metal || '#777', 0.8));
    const r = Math.min(3.2, Math.min(w, d) / 2 - 0.4), n = Math.max(1, Math.floor(Math.max(w, d) / (2 * r + 0.6)));
    for (let i = 0; i < n; i++) {
      const c = -Math.max(w, d) / 2 + Math.max(w, d) * (i + 0.5) / n, [x, z] = w >= d ? [c, 0] : [0, c];
      const th = Math.min(maxH - 0.8, rng.range(3.5, 6.5));
      k.cyl([x, 0.8 + th / 2, z], [r * 2, th, r * 2], i % 2 ? '#d8d4c8' : shade(theme.metal || '#999', 1.3), { seg: 16 });
      k.collider([x, 0.8 + th / 2, z], [r * 1.6, th, r * 1.6], false);
      k.cyl([x, 0.8 + th + 0.1, z], [r * 2 + 0.1, 0.2, r * 2 + 0.1], theme.accent?.[0] || '#c94', { seg: 16 });
      for (let y = 1.6; y < th; y += 1.2) k.cyl([x, 0.8 + y, z], [r * 2 + 0.06, 0.08, r * 2 + 0.06], shade(theme.metal || '#999', 0.8), { seg: 16 });
    }
    k.solid([0, 1.6, 0], [w * 0.95, 0.4, 0.4], theme.trim);
    return;
  }
  if (kind === 'pipes') {
    solidBase(k, w, d, 2.6, shade(theme.metal || '#777', 0.75));
    for (const y of (low ? [2.8] : [3.1, 3.8, 4.5])) for (const s of [-1, 1]) k.cyl([0, y, s * Math.min(1.2, d / 4)], [0.5, w - 0.4, 0.5], y > 4 ? theme.accent?.[0] || '#c94' : '#b8bcc4', { rz: Math.PI / 2, seg: 10 });
    for (let x = -w / 2 + 1; x < w / 2; x += 3) k.box([x, 3.8, 0], [0.25, 2.4, d - 0.6], shade(theme.metal || '#777', 0.6));
    return;
  }
  if (kind === 'containers') {
    solidBase(k, w, d, 2.6, '#6a6f78');
    const nx = Math.max(1, Math.floor(w / 6.2)), nz = Math.max(1, Math.floor(d / 2.6));
    const cols = ['#b5452e', '#2e6fb5', '#3d8a4a', '#c99a2e', '#6a6f78'];
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const x = -w / 2 + w * (i + 0.5) / nx, z = -d / 2 + d * (j + 0.5) / nz, c = rng.pick(cols);
      k.box([x, 1.3, z], [Math.min(6, w / nx - 0.2), 2.6, Math.min(2.4, d / nz - 0.15)], c);
      if (!low && rng.chance(0.45)) { const c2 = rng.pick(cols); k.solid([x, 3.9, z], [Math.min(6, w / nx - 0.2), 2.6, Math.min(2.4, d / nz - 0.15)], c2); }
    }
    if (w * d < 60) k.at(0, 0, 0, 0, kk => containers(kk, theme, rng));
    k.tags?.add('container');
    return;
  }
  if (kind === 'ruinWall') {
    // a broken wall block: one solid core, stones of different heights on top, a fallen piece, creepers
    const c = stoneC(theme, rng);
    solidBase(k, w, d, 2.4, shade(c, 0.95));
    for (let x = -w / 2 + 1; x < w / 2 - 0.5; x += 2) { const h = rng.range(0.4, low ? 0.8 : 2.6); k.solid([x, 2.4 + h / 2, rng.range(-d / 4, d / 4)], [1.9, h, Math.max(1.2, d - 1.4)], shade(c, rng.range(0.85, 1.1))); }
    for (let i = 0; i < 3; i++) k.box([rng.range(-w / 2, w / 2), rng.range(0.6, 2.2), (rng.chance(0.5) ? 1 : -1) * (d / 2 + 0.03)], [rng.range(0.8, 1.8), rng.range(0.8, 1.6), 0.06], theme.foliage?.[0] || '#4a7a3a');
    return;
  }
  if (kind === 'columns') {
    solidBase(k, w, d, 0.6, shade(stoneC(theme, rng), 0.9));
    k.solid([0, 1.4, 0], [w - 0.6, 1.6, Math.max(1, d - 2.4)], shade(stoneC(theme, rng), 0.95));
    for (let x = -w / 2 + 2; x <= w / 2 - 2; x += 4) k.at(x, 0.6, 0, rng.range(-0.3, 0.3), kk => ruinColumns(kk, theme, rng));
    return;
  }
  if (kind === 'outcrop') {
    solidBase(k, w * 0.98, d * 0.98, 2.2, shade(stoneC(theme, rng), 0.85));
    for (let i = 0; i < Math.max(2, Math.round(w * d / 30)); i++) k.at(rng.range(-w / 2 + 1.5, w / 2 - 1.5), 1.6, rng.range(-d / 2 + 1.2, d / 2 - 1.2), 0, kk => rockLump(kk, theme, rng, rng.range(2, 3.4), rng.range(1.6, 3.6), rng.range(2, 3.2), { collide: false }));
    if (theme.base === 'snow') k.box([0, 2.26, 0], [w * 0.9, 0.12, d * 0.9], '#f4f8fb');
    return;
  }
  if (kind === 'grove' || kind === 'market') {
    // a low wall (or hedge) round a patch of trees / stalls: the wall blocks, the inside is not reached
    const hedge = kind === 'grove' ? shade(theme.foliage?.[0] || '#4a7a3a', 0.8) : wallC(theme);
    for (const s of [-1, 1]) { k.solid([0, 1.1, s * (d / 2 - 0.3)], [w, 2.2, 0.6], hedge); k.solid([s * (w / 2 - 0.3), 1.1, 0], [0.6, 2.2, d], hedge); }
    k.collider([0, 1.1, 0], [w - 0.4, 2.2, d - 0.4], false);
    const n = Math.max(1, Math.round(w * d / 20));
    for (let i = 0; i < n; i++) {
      const x = rng.range(-w / 2 + 1.5, w / 2 - 1.5), z = rng.range(-d / 2 + 1.5, d / 2 - 1.5);
      if (kind === 'grove') k.at(x, 0, z, 0, kk => tree(kk, theme, rng, theme.tree, rng.range(0.8, 1.1)));
      else { k.box([x, 1.0, z], [1.8, 0.2, 1.4], rng.pick(theme.accent || ['#c94'])); k.box([x, 0.5, z], [1.5, 1.0, 1.1], theme.wood); }
    }
    return;
  }
  if (kind === 'hut') {
    solidBase(k, w, d, 1.0, shade(stoneC(theme, rng), 0.9));
    k.at(0, 1.0, 0, 0, kk => building(kk, theme, rng, { w: Math.min(w - 1, 6), d: Math.min(d - 1, 5), floors: 1 }));
    for (const s of [-1, 1]) if (w > 9) k.at(s * (w / 2 - 1.6), 1.0, 0, 0, kk => tree(kk, theme, rng, theme.tree, 0.8));
    return;
  }
  // (ch.46) the places' fills
  if (kind === 'quayCrane') {
    // a quay: a concrete apron with bollards on its edges and a harbour crane (the docks type's) on it; near the
    // middle line (low) a stack of containers stands in for the crane
    solidBase(k, w, d, 1.0, '#9a968e');
    k.box([0, 1.03, 0], [w - 0.2, 0.06, d - 0.2], '#b8b2a4');
    for (const s of [-1, 1]) for (let x = -w / 2 + 1; x < w / 2 - 0.5; x += 3) k.cyl([x, 1.35, s * (d / 2 - 0.5)], [0.4, 0.6, 0.4], '#2a2a2e', { seg: 10 });
    if (low || Math.min(w, d) < 5) { k.at(0, 1.0, 0, 0, kk => blockFill(kk, theme, rng, 'containers', w - 1, d - 1, 2.6)); return; }
    k.at(0, 1.0, 0, w > d ? Math.PI / 2 : 0, kk => dockCrane(kk, theme));
    k.tags?.add('crane'); k.tags?.add('harbor');
    return;
  }
  if (kind === 'railYard') {
    // ballast and one or two tracks along the long side, a train on one, a buffer stop at each end
    const along = w >= d, L = along ? w : d, D = along ? d : w, ts = D >= 7 ? [-1.8, 1.8] : [0];
    k.at(0, 0, 0, along ? 0 : Math.PI / 2, kk => {
      solidBase(kk, L, D, 0.3, '#8f8a80');
      for (const z of ts) for (const zz of [-0.7, 0.7]) kk.box([0, 0.38, z + zz], [L - 0.4, 0.1, 0.1], '#8a8e94');
      for (let x = -L / 2 + 0.6; x < L / 2 - 0.3; x += 0.9) for (const z of ts) kk.box([x, 0.32, z], [0.3, 0.06, 2.0], '#5a4636');
      if (L >= 9) kk.at(0, 0.3, ts[0], 0, k3 => train(k3, theme, rng, L >= 17 ? 2 : 1));
      for (const s of [-1, 1]) kk.solid([s * (L / 2 - 0.4), 0.7, ts[ts.length - 1]], [0.4, 0.8, 1.6], theme.accent?.[0] || '#c94');
    });
    k.tags?.add('rail'); k.tags?.add('train');
    return;
  }
  if (kind === 'platform') {
    // a station platform: a raised slab with its yellow edge lines, a roof on posts, benches and the name board
    const along = w >= d, L = along ? w : d, D = Math.min(along ? d : w, 6);
    k.at(0, 0, 0, along ? 0 : Math.PI / 2, kk => {
      solidBase(kk, L, D, 1.0, shade(theme.plaza || '#c8b89a', 0.95));
      for (const s of [-1, 1]) kk.box([0, 1.03, s * (D / 2 - 0.35)], [L - 0.2, 0.04, 0.3], '#e8c430');
      for (let x = -L / 2 + 1.5; x < L / 2 - 1; x += 4) kk.cyl([x, 2.4, 0], [0.22, 2.8, 0.22], theme.metal || '#888', { seg: 8 });
      if (!low) kk.box([0, 3.9, 0], [L - 0.6, 0.2, D - 0.8], shade(theme.roof?.[0] || '#666', 0.9));
      for (const x of [-L / 4, L / 4]) kk.box([x, 1.45, -0.6], [1.6, 0.12, 0.45], theme.wood || '#7a5a3a');
      kk.box([0, 3.0, 0.4], [2.2, 0.6, 0.08], '#f4f2ec'); kk.box([0, 3.0, 0.45], [1.6, 0.2, 0.02], '#2f5a9a');
    });
    k.tags?.add('station');
    return;
  }
  if (kind === 'schoolBlock') {
    if (low || Math.min(w, d) < 6) { blockBuilding(k, theme, rng, { w: w - 0.2, d: d - 0.2, h: Math.min(maxH, 3.2), color: shade(wallC(theme), 1.1) }); return; }
    solidBase(k, w, d, 0.4, theme.wallDark || shade(wallC(theme), 0.7));
    k.at(0, 0, 0, w >= d ? 0 : Math.PI / 2, kk => school(kk, theme, rng, Math.min(Math.max(w, d), 14) / 1.6));
    return;
  }
  if (kind === 'site') {
    // a building going up: the construction scene (steel frame, tower crane, stacked beams) where it fits, else a steel
    // frame of the field's own size; the inside is not walked
    solidBase(k, w, d, 0.3, '#9a8a70');
    k.collider([0, 1.6, 0], [w - 0.4, 3.2, d - 0.4], false);
    if (!low && Math.max(w, d) >= 10 && Math.min(w, d) >= 8) { k.at(0, 0.3, 0, w >= d ? 0 : Math.PI / 2, kk => constructionSite(kk)); return; }
    const steel = '#d88a2a', H2 = low ? 2.8 : Math.min(maxH, 6);
    for (let x = -w / 2 + 0.8; x <= w / 2 - 0.7; x += Math.max(2.4, (w - 1.6) / 3)) for (const z of [-d / 2 + 0.8, d / 2 - 0.8]) k.box([x, 0.3 + H2 / 2, z], [0.3, H2, 0.3], steel);
    for (let y = 2.8; y <= H2 + 0.31; y += 2.8) for (const z of [-d / 2 + 0.8, d / 2 - 0.8]) k.box([0, 0.3 + y, z], [w - 1.4, 0.25, 0.25], steel);
    for (let i = 0; i < 3; i++) k.box([0, 0.45 + i * 0.28, 0], [Math.min(4, w - 2), 0.26, 0.4], '#8a8a90');
    k.tags?.add('construction');
    return;
  }
  if (kind === 'graves') {
    // a graveyard: dark soil inside a low stone wall, graves in rows (the inside is not walked)
    for (const s of [-1, 1]) { k.solid([0, 0.45, s * (d / 2 - 0.2)], [w, 0.9, 0.4], '#8a8680'); k.solid([s * (w / 2 - 0.2), 0.45, 0], [0.4, 0.9, d], '#8a8680'); }
    k.collider([0, 0.6, 0], [w - 0.4, 1.2, d - 0.4], false);
    k.box([0, 0.03, 0], [w - 0.8, 0.06, d - 0.8], '#4f463e');
    for (let x = -w / 2 + 1.4; x < w / 2 - 0.8; x += 2.0) for (let z = -d / 2 + 1.3; z < d / 2 - 0.8; z += 1.8) k.at(x, 0, z, 0, kk => grave(kk, rng));
    k.tags?.add('grave');
    return;
  }
  blockBuilding(k, theme, rng, { w: w - 0.2, d: d - 0.2, h: H, color: wallC(theme) });
}
// a small fountain: a round basin of water and a spout (looks only)
export function smallFountain(k, theme) {
  const c = shade(theme.plaza || '#c8c0b0', 0.9);
  k.cyl([0, 0.3, 0], [2.0, 0.6, 2.0], c, { seg: 16 });
  k.cyl([0, 0.56, 0], [1.7, 0.06, 1.7], theme.water || '#5aa0d8', { seg: 16, m: 'water' });
  k.cyl([0, 1.0, 0], [0.3, 1.0, 0.3], c, { seg: 10 });
  k.part('sphere', [0, 1.6, 0], [0.7, 0.5, 0.7], '#e8f6ff', { m: 'water' });
  k.tags?.add('fountain');
}
// a gravestone (the scenery's grave, without its patch of grass)
function grave(k, rng) {
  const c = rng.pick(['#8a8a90', '#7a7a80', '#9a9890']);
  if (rng.chance(0.5)) { k.box([0, 0.55, 0], [0.8, 1.1, 0.22], c); k.part('cyl', [0, 1.1, 0], [0.8, 0.22, 0.8], c, { rx: Math.PI / 2, seg: 12 }); }
  else { k.box([0, 0.7, 0], [0.18, 1.4, 0.18], c); k.box([0, 1.0, 0], [0.8, 0.16, 0.16], c); }
}

// (2026-11-22, docs chapter 46, stage 2) what a field looks like as a whole, chosen per press inside its world:
//   EDGES   the rim: the world's cliff, a walled lot (the group's own wall on a masonry rim) or water round it (a
//           waterside quay)
//   FLOORS  the open squares' floor (the world's own colours: paving, metal, sand / earth, grass)
//   HEIGHTS what is added above the floor on this press: a lane up on catwalks, raised squares (terraces), or roofed
//           halls over two squares (on top of the seed's own heights)
export const EDGES = { industrial: ['cliff', 'wall', 'water'], ruins: ['cliff', 'wall', 'water'], nature: ['cliff', 'water', 'wall'], town: ['wall', 'water', 'cliff'] };
export const EDGE_NAMES = { cliff: '崖の縁', wall: '塀に囲まれた敷地', water: '水に面した岸' };
export const FLOORS = { industrial: ['plaza', 'metal', 'path', 'ground'], ruins: ['ground', 'plaza', 'grass', 'path'], nature: ['grass', 'ground', 'path'], town: ['plaza', 'path', 'grass', 'ground'] };
export const HEIGHT_USES = ['catwalks', 'terraces', 'halls'];
const ROCKY = new Set(['canyon', 'desert', 'volcanic', 'snow']);
// the skirt style for a rim (terrain.js emitSkirt): a cliff is the world's own rock (or rock in its colours), a wall or
// water rim is dressed masonry over the world's rock base
export const skirtFor = (edge, theme) => (edge === 'cliff' ? (ROCKY.has(theme.base) || theme.base === 'toy' ? theme.base : 'canyon') : theme.base === 'toy' ? 'toy' : 'floating');
// the wall of a walled lot, one stretch along a rim edge (`len` long along x, standing at y = 0): the group's own
// (concrete panels between posts, rough stone, a log palisade, a plastered wall with a cap); solid, never stood on
export function lotWall(k, theme, group, len, n) {
  const H = 2.6;
  if (group === 'industrial') { k.solid([0, H / 2, 0], [len, H, 0.3], shade(theme.wall?.[1] || '#9a9690', 1.05)); k.box([0, H - 0.25, 0.17], [len, 0.14, 0.04], theme.accent?.[0] || '#c94'); if (n % 2 === 0) k.box([-len / 2 + 0.15, H / 2 + 0.1, 0], [0.4, H + 0.2, 0.45], theme.metal || '#888'); }
  else if (group === 'ruins') { const c = theme.rock?.[n % (theme.rock?.length || 1)] || '#8a8478'; k.solid([0, H / 2 - 0.2, 0], [len, H - 0.4, 0.6], c); k.box([(n % 3 - 1) * 0.5, H - 0.2 + (n % 2) * 0.2, 0], [len * 0.6, 0.5 + (n % 2) * 0.3, 0.55], shade(c, 1.1)); }
  else if (group === 'nature') { for (let x = -len / 2 + 0.2; x < len / 2; x += 0.42) k.cyl([x, H / 2 + ((x * 7) % 0.3), 0], [0.4, H + ((x * 7) % 0.3), 0.4], shade(theme.wood || '#7a5a3a', 0.9 + ((x * 3) % 0.2)), { seg: 7 }); k.collider([0, H / 2, 0], [len, H, 0.4], false); }
  else { const c = wallC(theme); k.solid([0, H / 2, 0], [len, H, 0.35], c); k.box([0, H + 0.06, 0], [len + 0.04, 0.12, 0.5], theme.trim || shade(c, 0.8)); if (n % 3 === 0) k.box([0, H / 2, 0.19], [0.9, 1.2, 0.04], shade(c, 0.85)); }
  for (const c of k.colliders) c.walk = false;
}

// cover in an open square: four kinds per world group
export const COVER_KINDS = {
  industrial: ['barrels', 'container', 'sandbags', 'crates'],
  ruins: ['fallenColumn', 'brokenWall', 'rock', 'crates'],
  nature: ['rock', 'log', 'sandbags', 'crates'],
  town: ['lowWall', 'cart', 'planters', 'crates'],
};
export function laneCover(k, theme, rng, kind) {
  if (kind === 'barrels') { for (const [x, z] of [[-0.7, 0], [0.7, 0.1], [0, 0.9]]) k.at(x, 0, z, 0, kk => barrel(kk, theme, rng)); k.collider([0, 0.6, 0.3], [2.2, 1.2, 1.8], false); return; }
  if (kind === 'container') { const c = rng.pick(['#b5452e', '#2e6fb5', '#3d8a4a', '#c99a2e']); k.solid([0, 1.2, 0], [5, 2.4, 2.3], c); for (let i = 0; i < 7; i++) k.box([-2.1 + i * 0.7, 1.2, 1.16], [0.1, 2.1, 0.04], shade(c, 0.8)); k.tags?.add('container'); return; }
  if (kind === 'sandbags') { for (let y = 0; y < 3; y++) for (let i = 0; i < 4 - (y % 2); i++) k.part('sphere', [-1.2 + i * 0.8 + (y % 2) * 0.4, 0.2 + y * 0.32, 0], [0.85, 0.4, 0.6], shade('#b8a27a', 1 - y * 0.05)); k.collider([0, 0.55, 0], [3.0, 1.1, 0.7], false); return; }
  if (kind === 'crates') { k.at(0, 0, 0, 0, kk => crate(kk, theme, rng, 1.3)); k.at(1.2, 0, 0.2, 0.2, kk => crate(kk, theme, rng, 1.1)); k.at(0.4, 1.3, 0, 0.5, kk => crate(kk, theme, rng, 0.9)); return; }
  if (kind === 'fallenColumn') { const c = shade(stoneC(theme, rng), 1.15); k.cyl([0, 0.45, 0], [0.9, 3.4, 0.9], c, { rz: Math.PI / 2, seg: 10 }); k.collider([0, 0.45, 0], [3.4, 0.9, 0.9], false); k.box([1.9, 0.5, 0.2], [0.9, 1.0, 0.9], shade(c, 0.9)); return; }
  if (kind === 'brokenWall') { const c = stoneC(theme, rng); k.solid([0, 0.8, 0], [2.6, 1.6, 0.7], c); k.box([-0.6, 1.8, 0], [1.2, 0.5, 0.66], shade(c, 1.1)); return; }
  if (kind === 'rock') { k.at(0, 0, 0, 0, kk => rockLump(kk, theme, rng, 2.4, 1.5, 1.8)); return; }
  if (kind === 'log') { k.cyl([0, 0.4, 0], [0.8, 3.2, 0.8], shade(theme.wood || '#7a5a3a', 0.85), { rz: Math.PI / 2, seg: 9 }); k.cyl([0.5, 0.95, 0.1], [0.6, 2.4, 0.6], theme.wood || '#7a5a3a', { rz: Math.PI / 2, seg: 9 }); k.collider([0, 0.6, 0], [3.2, 1.2, 0.9], false); return; }
  if (kind === 'lowWall') { k.solid([0, 0.55, 0], [2.6, 1.1, 0.6], wallC(theme)); k.box([0, 1.14, 0], [2.7, 0.1, 0.7], theme.trim); return; }
  if (kind === 'cart') { k.solid([0, 0.75, 0], [2.4, 0.9, 1.3], theme.wood || '#7a5a3a'); for (const x of [-0.8, 0.8]) k.cyl([x, 0.4, 0.7], [0.8, 0.12, 0.8], '#3a3a3a', { rx: Math.PI / 2, seg: 10 }); k.box([0, 1.6, 0], [2.6, 0.12, 1.6], rng.pick(theme.accent || ['#c94'])); return; }
  if (kind === 'planters') { for (const x of [-0.9, 0.9]) k.at(x, 0, 0, 0, kk => planter(kk, theme, rng, 1.6, 1.0)); k.collider([0, 0.5, 0], [3.4, 1.0, 1.0], false); return; }
  // (ch.46) the places' cover
  if (kind === 'pallets') { for (const [x, y] of [[-0.7, 0], [0.7, 0], [0, 0.16]]) k.box([x, 0.08 + y, 0], [1.3, 0.14, 1.1], shade(theme.wood || '#7a5a3a', 1.1)); k.at(-0.6, 0.3, 0, 0, kk => crate(kk, theme, rng, 1.0)); k.at(0.6, 0.3, 0.1, 0.3, kk => crate(kk, theme, rng, 0.9)); k.collider([0, 0.65, 0], [2.6, 1.3, 1.2], false); return; }
  if (kind === 'stall') { marketStall(k, theme, rng); return; }
  if (kind === 'tomb') { const c = '#8a8a90'; k.solid([0, 0.7, 0], [2.2, 1.4, 0.6], c); k.part('cyl', [0, 1.4, 0], [2.2, 0.3, 0.6], shade(c, 1.1), { rx: Math.PI / 2, seg: 12 }); k.box([0, 0.05, 0.8], [2.4, 0.1, 1.0], '#4f463e'); k.at(1.6, 0, 0.6, 0, kk => grave(kk, rng)); k.tags?.add('grave'); return; }
  k.solid([0, 0.55, 0], [2.4, 1.1, 0.8], wallC(theme));
}

// a small prop in a square's corner (looks only, no collider that could close a way)
export function squareProp(k, theme, rng, group, placeProps = []) {
  // (ch.46) a place's own prop most of the time (looks only: any collider it brings is dropped)
  if (placeProps.length && rng.chance(0.65)) {
    const n = k.colliders.length, kind = rng.pick(placeProps);
    if (kind === 'bollard') { for (const x of [-0.5, 0.5]) k.cyl([x, 0.35, 0], [0.45, 0.7, 0.45], '#2a2a2e', { seg: 10 }); k.cyl([0.5, 0.75, 0], [0.55, 0.1, 0.55], '#2a2a2e', { seg: 10 }); k.part('sphere', [-0.1, 0.12, 0.6], [0.9, 0.24, 0.7], '#c8b48a'); k.tags?.add('harbor'); }
    else if (kind === 'crates') { crate(k, theme, rng, 0.9); k.at(0.9, 0, 0.2, 0.3, kk => crate(kk, theme, rng, 0.7)); }
    else if (kind === 'stall') marketStall(k, theme, rng);
    else if (kind === 'stoneLantern') stoneLantern(k, theme);
    else if (kind === 'lantern') lamp(k, theme, 'lantern');
    else if (kind === 'fountain') smallFountain(k, theme);
    else lamp(k, theme, 'post');
    k.colliders.length = n;
    return;
  }
  const r = rng.next();
  if (r < 0.35) { lamp(k, theme, theme.lamp === 'wall' ? 'post' : theme.lamp); return; }
  if (group === 'industrial') { if (r < 0.7) { barrel(k, theme, rng); k.at(0.8, 0, 0.3, 0, kk => barrel(kk, theme, rng)); } else { k.box([0, 0.08, 0], [1.4, 0.16, 1.2], theme.wood || '#7a5a3a'); k.at(0, 0.16, 0, 0, kk => crate(kk, theme, rng, 0.8)); } return; }
  if (group === 'ruins') { if (r < 0.7) { k.cyl([0, 0.6, 0], [0.5, 1.2, 0.5], shade(stoneC(theme, rng), 0.9)); k.part('sphere', [0, 1.35, 0], [0.4, 0.5, 0.4], theme.glow, { m: 'glow' }); } else k.box([0, 0.3, 0], [1.2, 0.6, 0.8], shade(stoneC(theme, rng), 1.1), { ry: 0.4 }); return; }
  if (group === 'nature') { if (r < 0.7) tree(k, theme, rng, theme.tree, 0.7); else k.at(0, 0, 0, 0, kk => rockLump(kk, theme, rng, 1.2, 0.8, 1.0, { collide: false })); return; }
  if (r < 0.7) planter(k, theme, rng, 1.2, 0.8); else { k.box([0, 0.45, 0], [1.4, 0.9, 0.8], theme.wood || '#7a5a3a'); k.box([0, 1.0, 0], [1.6, 0.12, 1.0], rng.pick(theme.accent || ['#c94'])); }
}

// 吹き抜け: four pillars and a roof frame with the middle open, over a square (only the pillars collide)
export function hall(k, theme, w, d, h) {
  const c = wallC(theme), dark = shade(c, 0.7);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.solid([sx * (w / 2 - 0.4), h / 2, sz * (d / 2 - 0.4)], [0.7, h, 0.7], c);
  const band = Math.min(2.2, Math.min(w, d) / 4);
  for (const s of [-1, 1]) {
    k.box([0, h + 0.2, s * (d / 2 - band / 2)], [w + 0.4, 0.4, band], dark);
    k.box([s * (w / 2 - band / 2), h + 0.2, 0], [band, 0.4, d - 2 * band], dark);
    k.box([0, h + 0.5, s * (d / 2 - 0.1)], [w + 0.4, 0.2, 0.2], theme.trim);
  }
  for (let x = -w / 2 + band; x < w / 2 - band; x += 1.6) k.box([x, h + 0.25, 0], [0.12, 0.12, d - 2 * band], shade(dark, 1.2));
}
