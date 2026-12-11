// The look yardstick (2026-11-21, docs chapter 45): how much there is to see in one built stage, read from the stage
// itself (nothing here changes a stage). Made to put a type's stage and an assembled one for the same request side by
// side (tools/diorama_look_eval.mjs). Four numbers:
//   kinds / items   the pieces that are not ground or plain ways — buildings, raised ways (catwalks, bridges, sunken
//                   channels), cover, gimmicks (anything that moves, sections, hazards) and dressing — as the number of
//                   different kinds (piece names without their numbers and sides) and of items (2 m cells their parts
//                   stand on: a piece holding 20 trees counts as the cells the trees stand on)
//   tiers           how many floor heights a player stands on (0.6 m bins of the reached floor, each 10 m² or more)
//   nearShare       the share of the reached floor with an item within 4 m (the rest is empty floor)
//   sameShare       the share of the items whose piece looks exactly like 2 or more other pieces (mirrored pairs of a
//                   symmetric FPS field are one look seen twice, so a look must come 3 times or more to count)
import { stageFloor } from './skeletonMeasure.js';

const CELL = 2;
const NEAR = 2; // cells (4 m)
const GROUP = {
  building: 'building', base: 'building', district: 'building', landmark: 'building',
  'route-high': 'raised', bridge: 'raised', 'route-low': 'raised',
  cover: 'cover',
  section: 'gimmick', hazard: 'gimmick',
  dressing: 'dressing', scenery: 'dressing', backdrop: 'dressing', plaza: 'dressing', added: 'dressing', checkpoint: 'dressing',
};
export const LOOK_GROUPS = ['building', 'raised', 'cover', 'gimmick', 'dressing'];
const isDio = o => o.role === 'diorama' && o.diorama;
// a piece's group: by its kind, but anything that moves is a gimmick and a raised walk in a 'route' piece is raised
export function groupOf(o) {
  const d = o.diorama;
  if (d.kind === 'terrain' || d.kind === 'entrance' || d.kind === 'goal' || d.kind === 'start') return null;
  if ((d.anims || []).length && d.kind !== 'landmark') return 'gimmick';
  if (GROUP[d.kind]) return GROUP[d.kind];
  if (d.kind === 'route') return (d.tags || []).includes('raised') || /高架|渡り廊下|空中/.test(o.name) ? 'raised' : null;
  return null;
}
const stem = name => String(name).replace(/[（(].*$/, '').replace(/[0-9０-９_]+/g, '').replace(/^[西東北南]の|[西東]$/g, '').replace(/ [西東]$/, '').trim();
const lookOf = o => (o.diorama.parts || []).map(p => `${p.g}:${p.s.map(v => Math.round(v * 5)).join('x')}:${p.c}`).sort().join('|');

export function lookMeasure({ objects, plan }) {
  const floor = stageFloor({ objects, plan });
  const pieces = objects.filter(isDio).map(o => ({ o, g: groupOf(o) })).filter(q => q.g);
  // items: the 2 m cells each piece's parts stand on (part centres, turned with the piece)
  const itemCells = new Set();
  const byGroup = Object.fromEntries(LOOK_GROUPS.map(g => [g, { kinds: new Set(), items: new Set() }]));
  const looks = new Map();
  const pieceCells = [];
  for (const { o, g } of pieces) {
    const ry = o.rot?.[1] || 0, c = Math.cos(ry), s = Math.sin(ry);
    const cells = new Set();
    for (const p of o.diorama.parts || []) {
      const x = o.pos[0] + p.p[0] * c + p.p[2] * s, z = o.pos[2] - p.p[0] * s + p.p[2] * c;
      cells.add(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`);
    }
    for (const k of cells) { itemCells.add(k); byGroup[g].items.add(k); }
    byGroup[g].kinds.add(stem(o.name));
    const lk = lookOf(o);
    looks.set(lk, (looks.get(lk) || 0) + 1);
    pieceCells.push({ lk, n: cells.size });
  }
  // the floor: reached 2 m cells; near = an item cell within 4 m
  const floorCells = [...floor.cells.keys()];
  const near = floorCells.filter(k => {
    const [x, z] = k.split(',').map(Number);
    for (let dx = -NEAR; dx <= NEAR; dx++) for (let dz = -NEAR; dz <= NEAR; dz++) if (itemCells.has(`${x + dx},${z + dz}`)) return true;
    return false;
  }).length;
  // tiers: heights of the reached standing spots (0.5 m grid: 40 spots = 10 m²)
  const bins = new Map();
  for (const [, [lo]] of floor.fine) { const b = Math.round(lo / 0.6); bins.set(b, (bins.get(b) || 0) + 1); }
  const tiers = [...bins.values()].filter(n => n >= 40).length;
  // items count where a player can see them up close: within 4 m of the reached floor (far backdrops are left out)
  const floorSet = new Set(floorCells);
  const nearFloor = k => { const [x, z] = k.split(',').map(Number); for (let dx = -NEAR; dx <= NEAR; dx++) for (let dz = -NEAR; dz <= NEAR; dz++) if (floorSet.has(`${x + dx},${z + dz}`)) return true; return false; };
  const totalItems = pieceCells.reduce((a, q) => a + q.n, 0) || 1;
  const same = pieceCells.filter(q => looks.get(q.lk) >= 3).reduce((a, q) => a + q.n, 0);
  const groups = Object.fromEntries(LOOK_GROUPS.map(g => [g, { kinds: byGroup[g].kinds.size, items: [...byGroup[g].items].filter(nearFloor).length }]));
  return {
    kinds: LOOK_GROUPS.reduce((a, g) => a + groups[g].kinds, 0),
    items: [...itemCells].filter(nearFloor).length,
    itemsAll: itemCells.size,
    groupsUsed: LOOK_GROUPS.filter(g => groups[g].items > 0).length,
    groups,
    tiers,
    nearShare: floorCells.length ? +(near / floorCells.length).toFixed(2) : 0,
    sameShare: +(same / totalItems).toFixed(2),
    floorCells: floorCells.length,
  };
}
