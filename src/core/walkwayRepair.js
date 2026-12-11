// A solid object across a road is the most common walking failure, whatever the scene is about (ruins, a village, a fort).
// The model draws a "narrow passage" as a 3 m box, a "big space" as a prop slab, or leaves a statue on the road.
// The walking check then fails and, until now, the whole stage went back to the model for a rewrite.
// This repairs only the objects that stop a road, only when that makes the road more passable, and keeps everything else:
// floors, roads, stated sizes, counts and every finished area. Nothing is repaired when the roads already pass.
//   1. a place-like solid (corridor / room / a prop named passage, hall, floor...) becomes the place it was meant to be:
//      a low one a walkable floor, a tall one a floor between two walls, opened to at least the road's width;
//   2. any other movable object is slid to the nearest free spot beside the road, kind and size unchanged;
//   3. a start or goal marker buried in the terrain is lifted to the terrain surface.
// Every step is kept only when the measured blockage falls; measurements are the real ones (the walker's radius and step).
import { createSpatialWorld, surfaceTop, getBounds, isWalkable, worldXZ, WALKING } from './spatialGeometry.js';
import { isGeneratedPrimitive } from './generatedSurface.js';
import { localRepairDisabled } from './localRepairSwitch.js';
import { inspectTerrainRoutes } from './terrainRouteInspection.js';

const MARKER_ROLES = new Set(['spawn', 'checkpoint', 'goal', 'exit', 'objective', 'room', 'window', 'trap', 'switch', 'key', 'light']);
const NEVER_MOVE = new Set(['ground', 'landform', 'water', 'terrain', 'wall', 'climb', 'platform', 'bridge', 'moving_platform', 'fragile', 'pit', 'hazard', 'lava', 'path']);
// Names that say "somewhere to walk", not "something to look at". A signpost or a tool is not a place.
const PLACE_NAME = /通路|廊下|回廊|通り道|参道|橋|床|広場|空間|ホール|部屋|ルーム|ステージ|フロア|プラットフォーム|テラス|passage|corridor|hall|room|floor|plaza|bridge|stage|terrace|walkway/i;
const NOT_A_PLACE = /道標|道具|道しるべ|看板|標識|柱|壁|扉|門|像|碑|石碑|台座/;
const FLAT = 0.6;
const WALL_THICKNESS = 0.6;
const MAX_SLIDE = 24;

const isBox = o => (o.type || 'box') === 'box' && !o.customModelUrl;
const isPrimitive = o => isGeneratedPrimitive(o) || o.role === 'prop' && o.surface !== undefined;
export function isPlaceLike(o) {
  if (!isBox(o) || !Array.isArray(o.size) || !Array.isArray(o.pos)) return false;
  if (o.role === 'corridor' || o.role === 'room') return true;
  return isPrimitive(o) && PLACE_NAME.test(String(o.name || '')) && !NOT_A_PLACE.test(String(o.name || ''));
}

function routeSamples(paths) {
  const found = [];
  for (const [index, path] of paths.entries()) {
    for (let i = 1; i < path.points.length; i++) {
      const a = path.points[i - 1], b = path.points[i], length = Math.hypot(b.x - a.x, b.z - a.z);
      if (!(length > 0)) continue;
      const count = Math.max(1, Math.ceil(length / 0.5)), nx = -(b.z - a.z) / length, nz = (b.x - a.x) / length;
      for (let n = 0; n <= count; n++) for (const side of [-1, 0, 1]) {
        const offset = side * Math.max(0, path.width / 2 - 0.45);
        found.push({ path: index, width: path.width, x: a.x + (b.x - a.x) * n / count + nx * offset, z: a.z + (b.z - a.z) * n / count + nz * offset });
      }
    }
  }
  return found;
}

// How many places along the roads a person cannot stand, and which objects stand in them.
export function measureRoadBlockage(objects, compilation) {
  const terrain = objects.find(o => o.id === '__generated_terrain');
  const paths = compilation?.source?.paths;
  if (!terrain || !Array.isArray(paths) || !paths.length) return { blocked: 0, issues: 0, by: new Map(), samples: 0, paths: [], terrain };
  const world = createSpatialWorld(objects), by = new Map();
  let blocked = 0;
  const samples = routeSamples(paths);
  for (const s of samples) {
    const y = surfaceTop(terrain, s.x, s.z);
    if (!Number.isFinite(y) || !world.blocked(s.x, s.z, y) && !world.dangerous(s.x, s.z, y)) continue;
    blocked++;
    const reach = WALKING.radius + 0.05;
    for (const o of objects) {
      if (o === terrain || isWalkable(o) || MARKER_ROLES.has(o.role) || !Array.isArray(o.pos) || !Array.isArray(o.size)) continue;
      const b = getBounds(o);
      if (s.x < b.minX - reach || s.x > b.maxX + reach || s.z < b.minZ - reach || s.z > b.maxZ + reach) continue;
      if (!(o.pos[1] + o.size[1] / 2 > y + 0.05 && o.pos[1] - o.size[1] / 2 < y + WALKING.height)) continue;
      if (!createSpatialWorld([o]).blocked(s.x, s.z, y)) continue;
      if (!by.has(o.id)) by.set(o.id, { object: o, samples: [] });
      by.get(o.id).samples.push(s);
    }
  }
  return { blocked, issues: inspectTerrainRoutes(objects, compilation).issues.length, by, samples: samples.length, paths, terrain };
}

// A tall box that was meant as a passage: a floor at the box's base between two walls as high as the box, as wide as the road needs.
function openPassage(o, minWidth) {
  const [w, h, d] = o.size, alongX = w > d, base = o.pos[1] - h / 2;
  const clear = Math.max(minWidth, 1.6, alongX ? d : w), length = alongX ? w : d;
  const local = (lx, lz) => worldXZ(o, lx, lz);
  const floor = { ...o, size: alongX ? [length, 0.2, clear] : [clear, 0.2, length], pos: [o.pos[0], base + 0.1, o.pos[2]], role: 'corridor' };
  const wall = (suffix, side) => {
    const off = side * (clear / 2 + WALL_THICKNESS / 2), [x, z] = local(alongX ? 0 : off, alongX ? off : 0);
    return { ...o, id: `${o.id}_wall_${suffix}`, name: `${o.name || o.id}の側壁`, role: 'wall', size: alongX ? [length, h, WALL_THICKNESS] : [WALL_THICKNESS, h, length], pos: [x, base + h / 2, z], supportId: undefined };
  };
  return [floor, wall('a', -1), wall('b', 1)].map(item => { if (item.supportId === undefined) delete item.supportId; return item; });
}

// A corridor is a thin walking floor; a model that draws a "narrow passage" as a tall corridor box gets neither a floor to walk on
// (its top is out of reach) nor a way through. Before the stage is built, such a box becomes the passage it names: a floor and two walls.
// A corridor with an explicit walking height (surfaceY) is a raised walkway the model meant, and is left alone.
export function openTallCorridors(draft) {
  const unchanged = { draft, changes: [] };
  if (localRepairDisabled() || !Array.isArray(draft?.objects)) return unchanged;
  const changes = [];
  const objects = draft.objects.flatMap(o => {
    if (!o || o.role !== 'corridor' || (o.type || 'box') !== 'box' || o.customModelUrl || o.surfaceY !== undefined || !Array.isArray(o.size) || !Array.isArray(o.pos) || !(o.size[1] > 2) || !o.size.every(Number.isFinite) || !o.pos.every(Number.isFinite)) return [o];
    const parts = openPassage({ ...o, rot: Array.isArray(o.rot) ? o.rot : [0, 0, 0] }, 1.6);
    changes.push({ id: o.id, kind: 'tallCorridorOpened', reason: o.id + 'は高さ' + o.size[1] + 'mのcorridor（薄い歩行床の役）で、通路として通れず上面にも届かないため、同じ位置・長さ・高さの「歩ける床と両側の壁」に作り替えた', before: { size: o.size }, after: { parts: parts.map(p => p.id) } });
    return parts;
  });
  return changes.length ? { draft: { ...draft, objects }, changes } : unchanged;
}

function halfExtents(o) {
  const yaw = o.rot?.[1] || 0, c = Math.abs(Math.cos(yaw)), s = Math.abs(Math.sin(yaw));
  return { hx: (c * o.size[0] + s * o.size[2]) / 2, hz: (s * o.size[0] + c * o.size[2]) / 2 };
}

// The nearest spot, within MAX_SLIDE metres, where the object's own (turned) footprint is clear of every road and
// the move adds no overlap with another solid. A thing already outside the floor or already overlapping something is
// not pushed farther out or into more: the move has to be an improvement, not a perfect layout.
function freeSpot(o, objects, paths, ground) {
  const { hx, hz } = halfExtents(o), clearance = WALKING.radius + 0.4, yaw = o.rot?.[1] || 0, c = Math.cos(yaw), s = Math.sin(yaw);
  const distance = (cx, cz, px, pz) => {
    const dx = px - cx, dz = pz - cz, lx = c * dx - s * dz, lz = s * dx + c * dz;
    return Math.hypot(Math.max(Math.abs(lx) - o.size[0] / 2, 0), Math.max(Math.abs(lz) - o.size[2] / 2, 0));
  };
  const gap = (cx, cz, a, b) => {
    const length = Math.hypot(b.x - a.x, b.z - a.z), steps = Math.max(1, Math.ceil(length / 0.25));
    let best = Infinity;
    for (let k = 0; k <= steps; k++) best = Math.min(best, distance(cx, cz, a.x + (b.x - a.x) * k / steps, a.z + (b.z - a.z) * k / steps));
    return best;
  };
  const onRoad = (x, z) => paths.some(path => path.points.slice(1).some((p, k) => gap(x, z, path.points[k], p) < path.width / 2 + clearance));
  const others = objects.filter(p => p !== o && !isWalkable(p) && !MARKER_ROLES.has(p.role) && p.role !== 'ground' && p.role !== 'landform' && Array.isArray(p.size) && Array.isArray(p.pos)).map(p => ({ x: p.pos[0], z: p.pos[2], ...halfExtents(p) }));
  const touching = q => Math.abs(o.pos[0] - q.x) < hx + q.hx && Math.abs(o.pos[2] - q.z) < hz + q.hz;
  const fresh = others.filter(q => !touching(q));
  const limit = ground ? { x: Math.max(ground.size[0] / 2 - hx - 0.5, Math.abs(o.pos[0] - ground.pos[0])), z: Math.max(ground.size[2] / 2 - hz - 0.5, Math.abs(o.pos[2] - ground.pos[2])) } : null;
  const dirs = Array.from({ length: 16 }, (_, k) => [Math.cos(k * Math.PI / 8), Math.sin(k * Math.PI / 8)]);
  for (let step = 1; step <= MAX_SLIDE; step++) for (const [dx, dz] of dirs) {
    const x = +(o.pos[0] + dx * step).toFixed(2), z = +(o.pos[2] + dz * step).toFixed(2);
    if (limit && (Math.abs(x - ground.pos[0]) > limit.x + 1e-6 || Math.abs(z - ground.pos[2]) > limit.z + 1e-6)) continue;
    if (onRoad(x, z) || fresh.some(q => Math.abs(x - q.x) < hx + q.hx + 0.3 && Math.abs(z - q.z) < hz + q.hz + 0.3)) continue;
    return { x, z, step };
  }
  return null;
}

// Start or goal markers buried in the terrain cannot be stood on. They are lifted to the surface; nothing else about them changes.
function liftBuriedMarkers(objects) {
  const terrain = objects.find(o => o.id === '__generated_terrain');
  if (!terrain) return { objects, changes: [] };
  const changes = [];
  const next = objects.map(o => {
    if (!['spawn', 'checkpoint', 'goal', 'exit'].includes(o.role) || !Array.isArray(o.pos) || !Array.isArray(o.size)) return o;
    const top = surfaceTop(terrain, o.pos[0], o.pos[2]);
    const bottom = o.pos[1] - o.size[1] / 2;
    if (!Number.isFinite(top) || top <= bottom + 0.3) return o;
    changes.push({ kind: 'buriedMarkerLifted', objectId: o.id, reason: `${o.id}は高さ${bottom.toFixed(2)}mに置かれ、そこは高さ${top.toFixed(2)}mの地形の中に埋まって立てないため、地形の表面へ持ち上げた`, before: { y: o.pos[1] }, after: { y: +(top + o.size[1] / 2).toFixed(3) } });
    return { ...o, pos: [o.pos[0], +(top + o.size[1] / 2).toFixed(3), o.pos[2]] };
  });
  return changes.length ? { objects: next, changes } : { objects, changes: [] };
}

// A start or goal marker standing inside a solid thing (a goal at the place the auction block now occupies) has no ground to stand on.
// It moves to the nearest free standing point within 5 m; its size, role and height above the floor do not change.
function freeBlockedMarkers(objects) {
  const markers = objects.filter(o => ['spawn', 'checkpoint', 'goal', 'exit'].includes(o.role) && Array.isArray(o.pos) && Array.isArray(o.size));
  if (!markers.length) return { objects, changes: [] };
  const solids = objects.filter(o => !markers.includes(o));
  const world = createSpatialWorld(solids);
  const changes = [];
  const next = objects.map(o => {
    if (!markers.includes(o)) return o;
    const bottom = o.pos[1] - o.size[1] / 2, standable = (x, z, y) => { const f = world.floor(x, z, y); return Number.isFinite(f) && !world.blocked(x, z, f) && !world.dangerous(x, z, f) ? f : null; };
    if (standable(o.pos[0], o.pos[2], bottom + 0.3) !== null) return o;
    for (let radius = 0.5; radius <= 5; radius += 0.5) for (let k = 0; k < 16; k++) {
      const angle = k * Math.PI / 8, x = +(o.pos[0] + Math.sin(angle) * radius).toFixed(2), z = +(o.pos[2] + Math.cos(angle) * radius).toFixed(2), floor = standable(x, z, bottom + 0.3);
      if (floor === null || Math.abs(floor - bottom) > 1.2) continue;
      changes.push({ kind: 'blockedMarkerMoved', objectId: o.id, reason: `${o.id}は固い物の中にあり立てなかったため、最寄りの立てる床へ${radius}m動かした`, before: { pos: o.pos }, after: { pos: [x, +(floor + o.size[1] / 2).toFixed(3), z] } });
      return { ...o, pos: [x, +(floor + o.size[1] / 2).toFixed(3), z] };
    }
    return o;
  });
  return changes.length ? { objects: next, changes } : { objects, changes: [] };
}

export function repairWalkways(objects, { compilation, normalize = x => x, limit = 6 } = {}) {
  const unchanged = { objects, changes: [] };
  if (localRepairDisabled() || !Array.isArray(objects) || !objects.length) return unchanged;
  const before = measureRoadBlockage(objects, compilation);
  let current = objects, state = before;
  const changes = [];
  if (before.blocked > 0) {
    const ground = objects.find(o => o.role === 'ground' && Array.isArray(o.size));
    const candidates = [...before.by.values()].filter(c => c.object && !c.object.designFeature && !NEVER_MOVE.has(c.object.role)).sort((a, b) => b.samples.length - a.samples.length).slice(0, limit);
    for (const { object, samples } of candidates) {
      const live = current.find(o => o.id === object.id);
      if (!live) continue;
      const roadWidth = Math.max(...samples.map(s => s.width));
      let trial = null, change = null;
      if (isPlaceLike(live)) {
        if (live.size[1] <= FLAT) {
          trial = current.map(o => o.id === live.id ? { ...o, role: 'platform' } : o);
          change = { kind: 'solidPlaceMadeWalkable', objectId: live.id, reason: `${live.id}（${live.name || live.role}）は道の上に立つ低い固い板で、歩けない物体として道を塞いでいたため、歩ける床へ直した（位置・大きさ・材質は同じ）`, before: { role: live.role }, after: { role: 'platform' } };
        } else {
          const parts = openPassage(live, roadWidth);
          trial = current.flatMap(o => o.id === live.id ? parts : [o]);
          change = { kind: 'solidPassageOpened', objectId: live.id, reason: `${live.id}（${live.name || live.role}）は道の上に立つ高さ${live.size[1]}mの固い箱で、通路のはずが通れなかったため、同じ位置・長さ・高さで「歩ける床と両側の壁」に作り替えた（通れる幅${parts[0].size[0] > parts[0].size[2] ? parts[0].size[2] : parts[0].size[0]}m）`, before: { role: live.role, size: live.size }, after: { parts: parts.map(p => p.id) } };
        }
      } else {
        const spot = freeSpot(live, current, before.paths, ground);
        if (spot) {
          trial = current.map(o => o.id === live.id ? { ...o, pos: [spot.x, o.pos[1], spot.z] } : o);
          change = { kind: 'obstructionMovedOffRoad', objectId: live.id, reason: `${live.id}が道を塞いでいたため、同じ種類・大きさのまま${spot.step}m離れた空きへ移動`, distance: spot.step, before: { pos: live.pos }, after: { pos: [spot.x, live.pos[1], spot.z] } };
        }
      }
      if (!trial) continue;
      const normalized = normalize(trial), measured = measureRoadBlockage(normalized, compilation);
      // Kept only when the roads become more passable: fewer failed checks, or the same checks with fewer blocked places.
      if (measured.issues < state.issues || measured.issues === state.issues && measured.blocked < state.blocked) {
        current = normalized; state = measured; changes.push({ ...change, blockedBefore: before.blocked, blockedAfter: measured.blocked });
        if (!measured.blocked) break;
      }
    }
  }
  const lifted = liftBuriedMarkers(current);
  if (lifted.changes.length) { current = normalize(lifted.objects); changes.push(...lifted.changes); }
  const freed = freeBlockedMarkers(current);
  if (freed.changes.length) { current = normalize(freed.objects); changes.push(...freed.changes); }
  return changes.length ? { objects: current, changes, blockedBefore: before.blocked, blockedAfter: state.blocked } : unchanged;
}
