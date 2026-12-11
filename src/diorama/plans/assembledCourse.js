// (2026-11-21, docs chapter 45, stage 2) The sections between the plateaus of an assembled course. The course types'
// obstacle modules (course.js MODULES: moving floors, sweeping bars, springs, vanishing steps, beams, lifts...) are
// built in their own frame (along +x, entry floor at y = 0, `len` long, rising `rise`), so they fit between two
// plateaus as they are. A course takes them in turns, so it does not run on one kind of crossing:
//   jump     jump stones (or stones that blink in turn)                  — the gap is jumped
//   cross    a beam, a moving floor, a belt, turning gears, rings          — the gap is crossed
//   climb    stairs, a spring, a lift, a climbing wall                     — the next plateau is higher
//   gimmick  a sweeping bar, hammers, pistons, wind, vanishing floor, barrels — something to time
// Each section starts at the edge of the plateau it leaves; what is left of the gap after it (and the height still to
// gain) is a short walkway or a few stones, so the walk check (validate.js, the same jumps as test play) runs from
// plateau to plateau through every section.
import { MODULES } from './course.js';
import { shade, tree, banner, lamp, crate, barrel, coin, rockLump, landmark, planter } from '../kit.js';
import { worldGroup, smallFountain } from './assembledDress.js';
import { PLACES, PLACE_LANDMARKS } from '../placeWords.js';
import { marketStall } from '../kit.js';
import { stoneLantern, tieredFountain } from '../kitParts.js';

export const SECTION_KINDS = {
  jump: ['stones', 'blinkStones','stagger','drums','broadjump','crateclimb'],
  cross: ['beam', 'mover', 'conveyor', 'gears', 'rings', 'stepBeam','slalom','twinbeam','archway','splitdeck','zigbeam','rest'],
  climb: ['climb', 'spring', 'lift', 'wall','terraces'],
  // (the type's own vanishing floor, 'blink', is left out: the walking tool could not cross it in time on any course,
  // while the vanishing stones (blinkStones) are crossed every time; they stand for 消える足場)
  gimmick: ['sweeper', 'hammers', 'pistons', 'wind', 'barrels','hurdles'],
};
export const KIND_NAMES = { jump: '跳ぶ', cross: '渡る', climb: '登る', gimmick: '仕掛け' };
const OWN = { stones: '跳び石', blinkStones: '消える足場', stepBeam: '細い平均台', wall: '登る壁' };
export const sectionName = id => OWN[id] || MODULES[id]?.name || id;
// a climbing wall: ledges 0.8 m apart up a wall face (jumped one by one), `rise` high
const wallLen = rise => Math.ceil(rise / 0.8) * 2.2 + 3.8;
// a module's length and rise (own sections: the stones and the stepped beam fit any gap)
export const sectionLen = (id, rise = 0) => (id === 'wall' ? wallLen(rise) : MODULES[id] ? MODULES[id].len : 0);
export const sectionRise = (id, rise = 0) => (id === 'wall' ? rise : MODULES[id] ? MODULES[id].rise : 0);

// Choose the sections of a course with `n` crossings, and the heights of its plateaus.
//   fixed: the heights the shape asks for (a climb), or null; fall: the course goes down; goalUp: the goal is raised
//   short: only sections of 14 m or less (a shaped course: shorter gaps keep its shape readable without large plateaus)
export function planSections(n, lr, { fixed = null, fall = false, goalUp = false, kinds = null, short = false, prefer = [] } = {}) {
  const order = kinds || (fall ? ['jump', 'cross', 'gimmick'] : ['jump', 'cross', 'climb', 'gimmick']);
  const restEvery=lr.int(3,5);
  const fits = id => !short || !MODULES[id] || MODULES[id].len <= 14;
  const pools = Object.fromEntries(Object.entries(SECTION_KINDS).map(([k, ids]) => [k, lr.shuffle(ids.filter(fits))]));
  // (2026-11-22, docs chapter 46) a place's own sections first in their kind's turn (a factory's belts and gears)
  if (prefer.length) for (const k of Object.keys(pools)) pools[k] = [...pools[k].filter(id => prefer.includes(id)), ...pools[k].filter(id => !prefer.includes(id))];
  const used = { jump: 0, cross: 0, climb: 0, gimmick: 0 };
  const take = kind => pools[kind][used[kind]++ % pools[kind].length];
  const heights = [fixed ? fixed[0] : 0];
  const out = [];
  for (let i = 0; i < n; i++) {
    const h0 = heights[i];
    const previous=out.at(-1)?.kind;
    let choices=order.filter(k=>k!==previous);
    if(i<2)choices=choices.filter(k=>k!=='gimmick');
    if(!choices.length)choices=order;
    let kind=lr.pick(choices);
    let dh, id;
    if (fixed) {
      dh = fixed[i + 1] - fixed[i];
      // a climb of 2.4 m or more: a climbing section that does not overshoot (stones gain what is left)
      if (dh >= 2.3) { kind = 'climb'; id = lr.pick(dh >= 4.4 ? ['lift', 'spring', 'wall'] : dh >= 3.9 ? ['spring', 'wall', 'climb'] : ['climb', 'wall']); }
      else if (kind === 'climb') kind = 'cross';
      id = id || take(kind);
      if (sectionRise(id, dh) > dh + 0.05 && dh >= 0) { kind = 'jump'; id = 'stones'; }
      // going down: nothing that rises first (its end would leave a drop of 3 m or more)
      if (dh < 0 && sectionRise(id) > 0.05) id = kind === 'gimmick' ? 'sweeper' : kind === 'cross' ? 'beam' : 'stones';
    } else if (fall) {
      id = take(kind);
      if (sectionRise(id) > 0.05) id = kind === 'jump' ? 'stones' : kind === 'cross' ? 'beam' : 'sweeper';
      dh = -2.4;
    } else {
      // a course goes up gently; a climb gains its section's rise; never above 9.6 m
      if (kind === 'climb' && h0 > 4.8) kind = 'gimmick';
      id = take(kind);
      const rise = id === 'wall' ? lr.pick([2.4, 3.2]) : sectionRise(id);
      const extra = kind === 'climb' ? 0 : kind === 'jump' ? lr.pick([0.6, 1.2, -1.2]) : lr.pick([0, 0, 0.6]);
      dh = Math.max(-h0, rise + extra);
      if (h0 + dh > 9.6) dh = Math.max(-h0, -1.2);
      if (sectionRise(id, rise) > dh + 0.05 && !(id === 'wall')) { kind = 'jump'; id = 'stones'; }
      if (id === 'wall') dh = Math.max(dh, rise);
    }
    if(i>0&&i%restEvery===0&&!fixed&&!fall){kind='cross';id='rest';dh=0;}
    if (goalUp && i === n - 1) dh += 1.2;
    heights.push(Math.round((h0 + dh) * 10) / 10);
    out.push({ kind, id, rise: id === 'wall' ? Math.max(0.8, dh) : sectionRise(id) });
  }
  if (fall) { const lo = Math.min(...heights); for (let i = 0; i < heights.length; i++) heights[i] = Math.round((heights[i] - lo) * 10) / 10; }
  return { sections: out, heights };
}

// how long a gap a section needs: the section, then stones for the height still to gain (or a short walk)
export function gapNeeded(sec, dh) {
  if (sec.id === 'stones' || sec.id === 'blinkStones') { const k = Math.max(2, Math.ceil(Math.abs(Math.max(0, dh)) / 0.95)); return (k + 1) * 2.3; }
  if (sec.id === 'stepBeam') return Math.max(7, Math.abs(dh) / 0.25 * 0.8);
  const up = dh - sec.rise;
  const k = up > 0.05 ? Math.ceil(up / 0.95) : up < -2.0 ? Math.ceil(-up / 1.5) : 0;
  return sectionLen(sec.id, sec.rise) + (k ? (k + 1) * 1.6 : 1.2);
}

// a climbing wall along +x: a tall wall face on one side and ledges sticking out of it, each 0.8 m higher, jumped
// one by one. The ledges are thin slabs 1.8 m deep, 2.2 m apart, with air under them, as the jump stones are (blocks
// touching each other, or a floor under the ledges, let the test play's body slip down beside a taller face).
function climbWall(k, theme, rise, base) {
  const n = Math.ceil(rise / 0.8), len = wallLen(rise);
  const wc = shade(theme.rock?.[0] || '#8a8070', 0.95);
  k.floor([0.9, -0.2, 0], [1.8, 0.4, 3.2], theme.plaza);
  k.solid([len / 2, (rise + 2.2 - base) / 2 + base, -2.1], [len, rise + 2.2 - base, 0.8], wc);
  for (let i = 1; i <= n; i++) {
    const x = 1.8 + i * 2.2 - 0.9, y = Math.min(rise, i * rise / n);
    k.floor([x, y - 0.2, -0.3], [1.8, 0.4, 2.6], theme.accent[i % theme.accent.length]);
    k.box([x, y - 0.55, -1.3], [1.6, 0.3, 0.6], shade(wc, 0.8));
    for (let h = 0.6; h < 2.2; h += 0.7) k.part('sphere', [x - 0.3 + (h % 0.9), y + h, -1.65], [0.3, 0.26, 0.2], theme.accent[(i + 1) % theme.accent.length]);
  }
  // the top: a landing level with the last ledge, 0.4 m on from it
  const x0 = 1.8 + n * 2.2 + 0.4;
  k.floor([(x0 + len) / 2, rise - 0.2, 0], [len - x0 + 0.04, 0.4, 3.2], theme.path);
}

// Build one section between two plateaus: link { p0, p1, A, B } (p0 on A's edge, p1 on B's), `sec` from planSections.
// Returns false for the stones (assembled.js lays those as before).
export function emitSection(stage, theme, rng, L0, sec, index) {
  if (sec.id === 'stones' || sec.id === 'blinkStones' || sec.id === 'stepBeam') return false;
  const [x0, z0] = L0.p0, [x1, z1] = L0.p1;
  const dist = Math.hypot(x1 - x0, z1 - z0), ux = (x1 - x0) / (dist || 1), uz = (z1 - z0) / (dist || 1);
  const ry = Math.atan2(-uz, ux);
  const h = L0.A.h, len = sectionLen(sec.id, sec.rise), hm = h + sec.rise, rest = dist - len, up = L0.B.h - hm;
  const base = h + 3; // pillars down to the floor of the gaps (-4)
  if (globalThis.process?.env?.SEC_DEBUG) console.log("sec", index, sec.id, "dist", dist.toFixed(1), "len", len, "rest", rest.toFixed(1), "up", up.toFixed(2), "p0", L0.p0, "p1", L0.p1);
  stage.piece(`${index}. ${sectionName(sec.id)}`, 'section', k => k.at(x0, h, z0, ry, kk => {
    if (sec.id === 'wall') climbWall(kk, theme, sec.rise, -base);
    else MODULES[sec.id].build(kk, { theme, rng, base, short: false });
    // what is left of the gap: stones up to the next plateau, else a walkway (a drop at its end is stepped off)
    if (rest > 0.2) {
      if (up > 0.05 && up <= rest * 0.5) {
        const n=Math.max(2,Math.ceil(up/.2));
        for(let i=0;i<n;i++) kk.floor([len+rest*(i+.5)/n,sec.rise+up*(i+1)/n-.2,0],[rest/n+.05,.4,3.4],theme.path);
      } else if (up > 0.05) {
        // a landing at the module's end (as the types' walkway after a section), then stones 2 m across with centres
        // at most 2.4 m apart: every jump clears 1.4 m or less and rises 0.95 m or less
        const land = Math.min(1.2, rest / 3), rest2 = rest - land;
        kk.floor([len + land / 2 - 0.1, sec.rise - 0.25, 0], [land + 0.2, 0.5, 3], theme.path);
        const n = Math.max(Math.ceil(up / 0.95), Math.ceil(rest2 / 2.4) - 1, 1);
        for (let s = 1; s <= n; s++) {
          const x = len + land + rest2 * s / (n + 1), y = sec.rise + up * s / (n + 1);
          kk.cyl([x, y - 0.2, 0], [2.0, 0.4, 2.0], theme.accent[s % theme.accent.length], { seg: 12 });
          kk.collider([x, y - 0.2, 0], [1.8, 0.4, 1.8], true);
          kk.box([x, y - 0.4 - (base + y) / 2, 0], [0.5, base + y, 0.5], theme.metal);
        }
      } else if (up < -2.0) {
        // a big drop to the next plateau: stones stepping down (1.5 m at most each)
        const land = Math.min(1.2, rest / 3), rest2 = rest - land;
        kk.floor([len + land / 2 - 0.1, sec.rise - 0.25, 0], [land + 0.2, 0.5, 3], theme.path);
        const n = Math.max(Math.ceil(-up / 1.5) - 1, Math.ceil(rest2 / 2.4) - 1, 1);
        for (let s = 1; s <= n; s++) {
          const x = len + land + rest2 * s / (n + 1), y = sec.rise + up * s / (n + 1);
          kk.cyl([x, y - 0.2, 0], [2.0, 0.4, 2.0], theme.accent[s % theme.accent.length], { seg: 12 });
          kk.collider([x, y - 0.2, 0], [1.8, 0.4, 1.8], true);
          kk.box([x, y - 0.4 - (base + y) / 2, 0], [0.5, base + y, 0.5], theme.metal);
        }
      } else {
        kk.floor([len + rest / 2, sec.rise - 0.25, 0], [rest + 0.4, 0.5, 3], theme.path);
        kk.box([len + rest / 2, sec.rise - 0.53, 0], [rest + 0.5, 0.08, 3.1], shade(theme.path, 0.7));
        kk.box([len + rest / 2, sec.rise - 0.5 - (base + sec.rise) / 2, 0], [0.6, base + sec.rise, 0.6], theme.metal);
        if (rest > 3) for (let c = len + 1.2; c < dist - 0.8; c += 2.2) kk.at(c, sec.rise + 1.2, 0, 0, k3 => coin(k3));
      }
    }
  }), { label: `${index}. ${sectionName(sec.id)}（${KIND_NAMES[sec.kind]}）` });
  // a gate where the section starts (on the plateau's edge, either side of the way, its colour by the kind)
  const gc = { jump: theme.accent[0], cross: theme.accent[1] || theme.trim, climb: theme.accent[2] || theme.accent[0], gimmick: '#e0393e' }[sec.kind];
  stage.piece(`${index}. 区間の門`, 'building', k => k.at(x0, h, z0, ry, kk => {
    for (const s of [-1, 1]) { kk.solid([-0.7, 1.7, s * 2.6], [0.5, 3.4, 0.5], shade(theme.wall?.[0] || '#999', 0.95)); kk.box([-0.7, 3.5, s * 2.6], [0.7, 0.2, 0.7], gc); }
    kk.box([-0.7, 3.4, 0], [0.4, 0.4, 5.6], gc);
    kk.box([-0.7, 2.9, 0], [0.06, 0.7, 2.6], theme.trim);
  }), { label: `${index}. 区間の門（${KIND_NAMES[sec.kind]}）` });
  return true;
}

// The plateaus' dressing: the world's trees, props and flags along their edges (never on the way across, never at a
// section's ends), and the course's centre piece on a scenery islet in a free slot (or the goal plateau's far corner).
export function dressCourse(stage, theme, rng, lr, { areas, links, keep, free, goal, lookouts = [], places = [] }) {
  const group = worldGroup(theme);
  const clear = (x, z) => keep.every(([kx, kz, r]) => Math.hypot(x - kx, z - kz) > r) && links.every(l => {
    // off the straight way across each plateau between its two link points
    const [ax, az] = l.p0, [bx, bz] = l.p1;
    return Math.hypot(x - ax, z - az) > 3.4 && Math.hypot(x - bx, z - bz) > 3.4;
  });
  const props = [];
  areas.forEach((A, i) => {
    const w = A.x1 - A.x0, d = A.z1 - A.z0;
    const spots = [];
    for (let t = 0.1; t < 1; t += 0.16) spots.push([A.x0 + w * t, A.z0 + 1.2], [A.x0 + w * t, A.z1 - 1.2], [A.x0 + 1.2, A.z0 + d * t], [A.x1 - 1.2, A.z0 + d * t]);
    const [cx, cz] = [(A.x0 + A.x1) / 2, (A.z0 + A.z1) / 2];
    const ok = lr.shuffle(spots.filter(([x, z]) => clear(x, z) && Math.hypot(x - cx, z - cz) > 3));
    // (a small plateau, such as an island of the sea course, keeps its middle clear: props only on a larger one)
    const n = Math.min(w, d) < 11 ? 0 : Math.min(ok.length, Math.max(4, Math.round(w * d / 14)));
    const placed = [];
    for (const [x, z] of ok) { if (placed.length >= n) break; if (placed.every(([px, pz]) => Math.hypot(px - x, pz - z) > 2.0)) placed.push([x, z]); }
    props.push({ A, i, spots: placed });
  });
  const worldKinds = { industrial: ['barrels', 'crates', 'lamp', 'banner', 'tree'], ruins: ['rock', 'column', 'tree', 'banner', 'tree'], nature: ['tree', 'tree', 'rock', 'banner', 'lamp'], town: ['tree', 'planter', 'lamp', 'banner', 'crates'] }[group];
  // (ch.46) the places the request names put their own props in turn with the world's (bollards and cargo on a
  // harbour's plateaus, stalls on a market's, stone lanterns on a temple's)
  const placeKinds = [...new Set(places.flatMap(id => PLACES[id]?.course || []))];
  const kinds = placeKinds.length ? worldKinds.flatMap((w, q) => [placeKinds[q % placeKinds.length], w]) : worldKinds;
  props.forEach(({ A, i, spots }) => stage.piece(`${A.name}の飾り`, 'dressing', k => spots.forEach(([x, z], j) => k.at(x, A.h, z, lr.range(0, 6.28), kk => {
    const kind = kinds[(i + j) % kinds.length];
    if (kind === 'tree') tree(kk, theme, rng, theme.tree, lr.range(0.6, 0.85));
    else if (kind === 'banner') banner(kk, theme.accent[(i + j) % theme.accent.length], 2.2);
    else if (kind === 'lamp') lamp(kk, theme);
    else if (kind === 'barrels') { barrel(kk, theme, rng); kk.at(0.8, 0, 0.2, 0, k3 => barrel(k3, theme, rng)); }
    else if (kind === 'crates') { crate(kk, theme, rng, 1.0); kk.at(0.2, 1.0, 0, 0.4, k3 => crate(k3, theme, rng, 0.7)); }
    else if (kind === 'rock') rockLump(kk, theme, rng, 1.4, 1.0, 1.2, { collide: false });
    else if (kind === 'bollard') { kk.cyl([0, 0.35, 0], [0.45, 0.7, 0.45], '#2a2a2e', { seg: 10 }); kk.cyl([0, 0.72, 0], [0.6, 0.08, 0.6], '#2a2a2e', { seg: 10 }); kk.part('sphere', [0.6, 0.12, 0.3], [0.9, 0.24, 0.7], '#c8b48a'); kk.tags?.add('harbor'); }
    else if (kind === 'container') { const c = lr.pick(['#b5452e', '#2e6fb5', '#3d8a4a', '#c99a2e']); kk.box([0, 0.75, 0], [3, 1.5, 1.4], c); for (let q = 0; q < 5; q++) kk.box([-1.2 + q * 0.6, 0.75, 0.71], [0.08, 1.3, 0.04], shade(c, 0.8)); kk.tags?.add('container'); }
    else if (kind === 'stall') { const n = kk.colliders.length; marketStall(kk, theme, rng); kk.colliders.length = n; }
    else if (kind === 'stoneLantern') { const n = kk.colliders.length; stoneLantern(kk, theme); kk.colliders.length = n; }
    else if (kind === 'lantern') lamp(kk, theme, 'lantern');
    else if (kind === 'fountain') smallFountain(kk, theme);
    else if (kind === 'rail') { for (const z of [-0.5, 0.5]) kk.box([0, 0.08, z], [2.6, 0.1, 0.08], '#8a8e94'); for (let x = -1.1; x <= 1.1; x += 0.55) kk.box([x, 0.03, 0], [0.22, 0.06, 1.4], '#5a4636'); kk.tags?.add('rail'); }
    else if (kind === 'grave') { const c = lr.pick(['#8a8a90', '#7a7a80']); kk.box([0, 0.5, 0], [0.7, 1.0, 0.2], c); kk.part('cyl', [0, 1.0, 0], [0.7, 0.2, 0.7], c, { rx: Math.PI / 2, seg: 12 }); kk.tags?.add('grave'); }
    else if (kind === 'column') { kk.cyl([0, 1.1, 0], [0.7, 2.2, 0.7], shade(theme.rock?.[0] || '#999', 1.15), { seg: 10 }); kk.box([0, 2.3, 0], [0.9, 0.2, 0.9], theme.rock?.[0] || '#999'); }
    else planter(kk, theme, rng, 1.2, 0.8);
  })), { label: `${A.name}の飾り` }));
  // (2026-11-22, docs chapter 46, stage 3) the plateaus' rims dressed in the world's way, so their striped sides read as
  // part of the world from the overview: icing with drips (sweets), hanging vines (ruins, outdoors), a riveted steel band
  // (industrial), a trim band with planted pots (towns). Looks only (no collider) and below the floor's edge, so a jump
  // from the rim or a section leaving it is not touched; none within 2.6 m of where a section leaves or arrives.
  const rim = theme.id === 'candy_land' ? 'icing' : group === 'nature' || group === 'ruins' ? 'vines' : group === 'industrial' ? 'steel' : 'trim';
  const ends = links.flatMap(l => [l.p0, l.p1]);
  stage.piece('台地の縁飾り', 'dressing', k => areas.forEach((A, ai) => {
    const sides = [[A.x0, A.z0, A.x1, A.z0, 0, -1], [A.x0, A.z1, A.x1, A.z1, 0, 1], [A.x0, A.z0, A.x0, A.z1, -1, 0], [A.x1, A.z0, A.x1, A.z1, 1, 0]];
    sides.forEach(([x0, z0, x1, z1, ox, oz], si) => {
      const len = Math.hypot(x1 - x0, z1 - z0), along = oz !== 0;
      for (let t = 0.6, q = 0; t < len - 0.5; t += 1.0, q++) {
        const x = x0 + (x1 - x0) * t / len + ox * 0.1, z = z0 + (z1 - z0) * t / len + oz * 0.1;
        if (ends.some(([ex, ez]) => Math.hypot(ex - x, ez - z) < 2.6)) continue;
        const sz = along ? [1.02, 0, 0.14] : [0.14, 0, 1.02], n = ai * 31 + si * 7 + q;
        const drop = 1.0 + ((n * 37) % 21) / 10;
        if (rim === 'icing') {
          k.box([x, A.h - 0.32, z], [sz[0], 0.62, sz[2] + (along ? 0.06 : 0)], '#fff4f8');
          k.cyl([x, A.h - 0.6 - drop / 2, z], [0.5, drop, 0.5], n % 3 ? '#fff4f8' : theme.accent[n % theme.accent.length], { seg: 8 });
          k.part('sphere', [x, A.h - 0.6 - drop, z], [0.56, 0.44, 0.56], n % 3 ? '#fff4f8' : theme.accent[n % theme.accent.length]);
        } else if (rim === 'vines') {
          k.box([x, A.h - 0.12, z], [sz[0], 0.22, sz[2]], shade(theme.foliage?.[0] || '#4a7a3a', 0.9));
          if (n % 2 === 0) k.box([x, A.h - 0.2 - drop * 0.75, z], [along ? 0.45 : 0.1, drop * 1.5, along ? 0.1 : 0.45], theme.foliage?.[n % (theme.foliage?.length || 1)] || '#4a7a3a', { m: 'leaf' });
        } else if (rim === 'steel') {
          k.box([x, A.h - 0.42, z], [sz[0], 0.8, sz[2]], shade(theme.metal || '#888', 1.1));
          if (n % 2 === 0) k.part('sphere', [x + ox * 0.08, A.h - 0.3, z + oz * 0.08], [0.14, 0.14, 0.14], shade(theme.metal || '#888', 0.7));
          if (n % 4 === 0) k.box([x, A.h - 0.62 - drop / 2, z], [along ? 0.12 : 0.1, drop, along ? 0.1 : 0.12], theme.accent?.[0] || '#c94');
        } else {
          k.box([x, A.h - 0.18, z], [sz[0], 0.32, sz[2]], theme.trim || shade(theme.wall?.[0] || '#ccc', 0.8));
          if (n % 3 === 0) k.box([x, A.h - 0.6, z], [along ? 0.7 : 0.3, 0.4, along ? 0.3 : 0.7], shade(theme.wall?.[0] || '#b8a890', 0.85));
          if (n % 3 === 0) k.part('sphere', [x, A.h - 0.32, z], [0.6, 0.3, 0.6], theme.foliage?.[n % (theme.foliage?.length || 1)] || '#4a7a3a', { m: 'leaf' });
        }
      }
    });
  }), { label: '台地の縁飾り' });
  // the lookouts: a flag and a lamp on each
  if (lookouts.length) stage.piece('見晴らしの段', 'dressing', k => lookouts.forEach((r, i) => {
    k.at(r.x0 + 1, r.h, r.z0 + 1, 0, kk => banner(kk, theme.accent[i % theme.accent.length], 2.6));
    k.at(r.x1 - 1, r.h, r.z1 - 1, 0, kk => lamp(kk, theme));
    // a low wooden fence round the top (looks only)
    for (const z of [r.z0 + 0.15, r.z1 - 0.15]) { k.box([(r.x0 + r.x1) / 2, r.h + 0.75, z], [r.x1 - r.x0, 0.1, 0.1], theme.wood); for (let x = r.x0 + 0.2; x <= r.x1; x += 1) k.box([x, r.h + 0.4, z], [0.12, 0.8, 0.12], shade(theme.wood, 0.85)); }
  }), { label: '見晴らしの段' });
  // the centre piece on the goal's plateau (seen from the course), and a scenery islet in a free slot
  let top = 0;
  // (ch.46) a place's own centre piece: a big fountain for 噴水, a lighthouse for a harbour, a station, a school
  const placeCentre = places.includes('fountain') ? 'fountain' : places.map(id => PLACE_LANDMARKS[id]).find(Boolean);
  if (goal) stage.piece('コースの主役', 'landmark', k => k.at(goal.x, goal.h, goal.z, lr.range(0, 6.28), kk => {
    if (placeCentre === 'fountain') { tieredFountain(kk, theme); kk.tags?.add('fountain'); top = goal.h + 4.8; return; }
    top = goal.h + landmark(kk, theme, rng, placeCentre || theme.landmark, goal.size || 4).top;
  }), { label: 'コースの主役' });
  // (ch.46) beside a factory course the islet carries a factory shed (saw-tooth roof, two chimneys), else trees
  const shed = places.includes('factory');
  if (free) stage.piece('景色の小島', 'scenery', k => {
    k.floor([free.x, free.h - 0.6, free.z], [free.w, 1.2, free.d], theme.grass);
    k.box([free.x, free.h - 2.6, free.z], [free.w - 1, 2.8, free.d - 1], shade(theme.rock?.[0] || '#887', 0.9));
    if (shed) {
      const W2 = free.w - 2, D2 = free.d - 2.4, c = theme.wall?.[1] || theme.wall?.[0] || '#c8c0b0';
      k.box([free.x, free.h + 1.8, free.z], [W2, 3.6, D2], c);
      for (let i = 0; i < 3; i++) k.box([free.x - W2 / 3 + i * W2 / 3, free.h + 4.1, free.z], [W2 / 3 - 0.1, 1.0, D2], shade(theme.roof?.[0] || '#888', 0.95), { rz: 0.45 });
      for (const s of [-1, 1]) k.cyl([free.x + s * W2 / 3, free.h + 5.2, free.z - D2 / 3], [0.7, 3.4, 0.7], theme.accent?.[0] || '#c94', { seg: 10 });
      k.box([free.x, free.h + 1.2, free.z + D2 / 2 + 0.03], [2.4, 2.4, 0.06], shade(theme.metal || '#888', 0.8));
      k.tags?.add('warehouse');
    } else for (const [dx, dz] of [[-1, -1], [1, 1], [1, -1], [-1, 1]]) k.at(free.x + dx * (free.w / 2 - 1.4), free.h, free.z + dz * (free.d / 2 - 1.4), 0, kk => tree(kk, theme, rng, theme.tree, 0.8));
  }, { label: shed ? '工場の小島' : '景色の小島' });
  return top;
}
