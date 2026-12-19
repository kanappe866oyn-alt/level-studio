// Prominence (目立つ, 2026-11-16): does what the request asked for read as the scene's subject in the overview?
// Measured on the built objects and the overview camera the app fits (generate.js overviewCamera -> render/fitView.js),
// never by rendering, so it runs in the node yardsticks:
//   centre piece  share of the frame its box covers (projected corners, clipped to the frame), how far its projected
//                 centre is from the frame centre (0 centre .. 1 the frame's edge), its height against the island's
//                 longer side
//   scenery       the island's floor share the asked things cover (their footprints), and in how many groups
//   rooms         whether each asked room kind can be told apart from the others: its own floor colour and furniture
// Thresholds: PROMINENT below.
import { PerspectiveCamera, Vector3 } from 'three';
import { fitView } from './render/fitView.js';
import { ROOM_KINDS } from './contents.js';

// centre piece: within centreDist of the frame's middle and either covering centreShare of the frame or as tall as
// centreHeight of the island's longer side (a slim tower covers little of the frame and still reads as the subject);
// scenery: covering sceneryShare of the island in at most sceneryGroups patches. Set against the eye on the 20 room and
// object requests' before / after pictures (docs ch.33); the eye wins where they disagree (hidden behind houses).
// scenery covering sceneryWide or more reads as everywhere, patches or not (a desert world's own palms)
export const PROMINENT = { centreShare: 0.045, centreHeight: 0.28, centreDist: 0.72, sceneryShare: 0.02, sceneryGroups: 4, sceneryWide: 0.06 };
// the editor's 3D view after a build (the free rectangle beside the card is about 1.6 : 1, fov 50)
const FOV = 50, ASPECT = 1.6;

const dio = objects => objects.filter(o => o.role === 'diorama' && o.pos && o.size);
const hasTag = (o, t) => (o.diorama?.tags || []).includes(t);

export function islandBounds(objects) {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const o of dio(objects)) {
    if (o.diorama?.kind !== 'terrain') continue;
    x0 = Math.min(x0, o.pos[0] - o.size[0] / 2); x1 = Math.max(x1, o.pos[0] + o.size[0] / 2);
    z0 = Math.min(z0, o.pos[2] - o.size[2] / 2); z1 = Math.max(z1, o.pos[2] + o.size[2] / 2);
  }
  return Number.isFinite(x0) ? { x0, x1, z0, z1, w: x1 - x0, d: z1 - z0 } : null;
}

function overviewCam(camera) {
  const cam = new PerspectiveCamera(FOV, ASPECT, 0.1, 2000);
  const view = camera?.bounds ? fitView(camera, cam) : camera;
  cam.position.set(...view.position);
  cam.up.set(0, 1, 0);
  cam.lookAt(new Vector3(...view.target));
  cam.updateMatrixWorld(true);
  cam.updateProjectionMatrix();
  return cam;
}

// box (min, max) -> { share, dist } on the camera's frame
function projectBox(cam, min, max) {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  const v = new Vector3();
  for (const x of [min[0], max[0]]) for (const y of [min[1], max[1]]) for (const z of [min[2], max[2]]) {
    v.set(x, y, z).project(cam);
    x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y);
  }
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const w = Math.max(0, Math.min(1, x1) - Math.max(-1, x0)), h = Math.max(0, Math.min(1, y1) - Math.max(-1, y0));
  return { share: (w * h) / 4, dist: Math.min(1, Math.max(Math.abs(cx), Math.abs(cy))) };
}

// the boxes of the pieces carrying a tag, merged
function tagBox(objects, tag) {
  const ps = dio(objects).filter(o => hasTag(o, tag) && o.diorama?.kind !== 'terrain');
  if (!ps.length) return null;
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (const o of ps) for (let a = 0; a < 3; a++) { min[a] = Math.min(min[a], o.pos[a] - o.size[a] / 2); max[a] = Math.max(max[a], o.pos[a] + o.size[a] / 2); }
  // the piece box of a landmark on a raised base starts at the base: measure from the floor it stands on
  return { min, max, pieces: ps };
}

export function centrePieceProminence(objects, camera, kind) {
  const box = tagBox(objects, kind);
  if (!box) return null;
  const isl = islandBounds(objects);
  const cam = overviewCam(camera);
  const { share, dist } = projectBox(cam, box.min, box.max);
  const height = box.max[1] - box.min[1];
  const heightRatio = isl ? height / Math.max(isl.w, isl.d) : 0;
  const r2 = v => Math.round(v * 1000) / 1000;
  return { share: r2(share), dist: r2(dist), height: r2(height), heightRatio: r2(heightRatio), prominent: (share >= PROMINENT.centreShare || heightRatio >= PROMINENT.centreHeight) && dist <= PROMINENT.centreDist };
}

// footprints of the pieces tagged `tag` (each placed copy counts: a batch piece holds several copies, so its parts'
// ground boxes are merged on a 1 m grid)
function groundCells(objects, tag) {
  const cells = new Set();
  for (const o of dio(objects).filter(o => hasTag(o, tag) && !['terrain', 'building', 'landmark'].includes(o.diorama?.kind))) {
    for (const p of o.diorama.parts || []) {
      const cx = o.pos[0] + p.p[0], cz = o.pos[2] + p.p[2];
      const y = o.pos[1] + p.p[1];
      const hw = Math.max(p.s[0], p.s[2]) / 2;
      if (y - (p.s[1] || 0) / 2 > o.pos[1] - o.size[1] / 2 + 6) continue; // parts high up (a tree's crown is fine, a sky banner not)
      for (let x = Math.floor(cx - hw); x <= Math.floor(cx + hw); x++) for (let z = Math.floor(cz - hw); z <= Math.floor(cz + hw); z++) cells.add(`${x},${z}`);
    }
  }
  return cells;
}
function groups(cells, gap = 3) {
  const list = [...cells].map(k => k.split(',').map(Number));
  const seen = new Set();
  let n = 0;
  for (let i = 0; i < list.length; i++) {
    if (seen.has(i)) continue;
    n++;
    const stack = [i];
    seen.add(i);
    while (stack.length) {
      const a = list[stack.pop()];
      for (let j = 0; j < list.length; j++) if (!seen.has(j) && Math.abs(list[j][0] - a[0]) <= gap && Math.abs(list[j][1] - a[1]) <= gap) { seen.add(j); stack.push(j); }
    }
  }
  return n;
}
export function sceneryProminence(objects, tag) {
  const isl = islandBounds(objects);
  if (!isl) return null;
  const cells = groundCells(objects, tag);
  const share = cells.size / (isl.w * isl.d);
  return { share: Math.round(share * 1000) / 1000, cells: cells.size, groups: cells.size ? groups(cells) : 0, prominent: cells.size > 0 && share >= PROMINENT.sceneryShare && (share >= PROMINENT.sceneryWide || groups(cells) <= PROMINENT.sceneryGroups) };
}

// rooms: each room piece (kind building, tagged with its room kind, tags.js) and its furniture piece (「<room>の家具」) and floor
// (「<room>の床」, when the type lays one); a kind is told apart when no other kind shares its floor colour and furniture
export function roomDistinction(objects, kinds) {
  const kindOf = o => (o.diorama?.tags || []).find(t => ROOM_KINDS[t] && t !== 'room');
  const rooms = dio(objects).filter(o => o.diorama?.kind === 'building' && kindOf(o));
  const sig = new Map();
  for (const r of rooms) {
    const source=r.diorama?.sourceName||r.name;
    const floor = objects.find(o => (o.diorama?.sourceName||o.name) === `${source}の床`);
    const furn = objects.find(o => (o.diorama?.sourceName||o.name) === `${source}の家具`);
    // the furniture's shapes (part sizes, which tell a bed from a desk or a shelf), not its colours (shared woods)
    const colours = furn ? [...new Set((furn.diorama.parts || []).filter(p => p.s[1] > 0.1).map(p => p.s.map(v => v.toFixed(1)).join('x')))].sort().join(' ') : '';
    const floorC = floor ? floor.diorama.parts?.[0]?.c || '' : '';
    const k = kindOf(r);
    if (!sig.has(k)) sig.set(k, { floors: new Set(), furn: new Set() });
    sig.get(k).floors.add(floorC);
    sig.get(k).furn.add(colours);
  }
  // a kind reads apart when its floor colour is its own and it has a piece of furniture no other kind in the stage has
  const out = {};
  for (const kind of kinds) {
    const mine = sig.get(kind);
    if (!mine) { out[kind] = { built: false, distinct: false }; continue; }
    const others = [...sig.entries()].filter(([k]) => k !== kind).map(([, v]) => v);
    const floorOwn = [...mine.floors].every(f => f && others.every(o => !o.floors.has(f)));
    const shapes = new Set([...mine.furn].flatMap(f => f.split(' ').filter(Boolean)));
    const otherShapes = new Set(others.flatMap(o => [...o.furn].flatMap(f => f.split(' ').filter(Boolean))));
    const furnOwn = [...shapes].some(x => !otherShapes.has(x));
    out[kind] = { built: true, floorOwn, furnOwn, distinct: floorOwn && furnOwn };
  }
  return out;
}

// the whole judgment for a stage and the contents it was asked for
export function judgeProminence(objects, report, contents) {
  if (!contents) return null;
  const out = {};
  if (contents.centerpiece) out.centerpiece = centrePieceProminence(objects, report.camera, contents.centerpiece) || { prominent: false, missing: true };
  if (contents.scenery?.length) out.scenery = Object.fromEntries(contents.scenery.map(s => [s.item, sceneryProminence(objects, s.item) || { prominent: false }]));
  const kinds = (contents.rooms || []).map(r => r.kind).filter(k => k !== 'room');
  if (kinds.length) out.rooms = roomDistinction(objects, [...new Set(kinds)]);
  return out;
}
