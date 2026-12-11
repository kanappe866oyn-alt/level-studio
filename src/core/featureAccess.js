import { analyzeWalkability } from './walkability.js';
import { createSpatialWorld, isUpright, surfaceTop, WALKING, worldXZ } from './spatialGeometry.js';
import { resolvePlayStart } from './playStart.js';

// 設備まで歩けるか: 床ごとの歩行検査では見えない「壁の裏に閉じ込められた作業台」を見つける。
// 開始点（既定は原点。立てなければ最寄りの床）から、各設備の脇に立てる点まで歩いて届くかを、実際の歩行検査（analyzeWalkability）で確かめる。
// 届かない設備を塞ぐ壁には、開口（左右の壁＋鴨居）を切って直す。直した後にもう一度測り、届く設備が増えたときだけ採用する。
const EQUIPMENT_ROLES = new Set(['prop', 'vehicle']);
const OPENING_WIDTHS = [2, 1.6, 2.4];
const SIDE = WALKING.radius + .35;

const finite = v => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite);

// What a person walks to: a thing standing on a floor, not one on a tabletop or hung on a wall.
export function accessTargets(objects, { buildings = false } = {}) {
  const floors = objects.filter(o => (['ground', 'platform', 'room'].includes(o.role) || o.id === '__generated_terrain') && o.type === 'box' && isUpright(o));
  const onFloor = (o, slack) => floors.some(f => { const y = surfaceTop(f, o.pos[0], o.pos[2]); return Number.isFinite(y) && Math.abs(y - (o.pos[1] - o.size[1] / 2)) <= slack; });
  return objects.filter(o => o.type === 'box' && finite(o.pos) && finite(o.size) && !o.attachment && !o.modelGrounding && isUpright(o) && Math.max(o.size[0], o.size[2]) >= .3 &&
    (EQUIPMENT_ROLES.has(o.role) ? onFloor(o, .12) : buildings && o.role === 'building' && !o.customModelUrl && onFloor(o, .8)));
}

function sideMarkers(o, floorY) {
  const u = o.size[0] / 2 + SIDE, v = o.size[2] / 2 + SIDE;
  return [[0, v], [0, -v], [u, 0], [-u, 0]].map(([dx, dz], i) => {
    const [x, z] = worldXZ(o, dx, dz);
    return { id: `__access_${o.id}_${i}`, of: o.id, role: 'checkpoint', type: 'box', pos: [x, floorY + .05, z], size: [.1, .1, .1], rot: [0, 0, 0] };
  });
}

export function inspectFeatureAccess(objects, { start = [0, 0, 0], buildings = false } = {}) {
  // Slopes, ladders and moving floors are not simulated by the walking check, so a thing on them cannot be judged here.
  if (objects.some(o => o.role === 'slope' || o.role === 'moving_platform' || (o.role === 'landform' && o.id !== '__generated_terrain') || (o.role === 'climb' && o.variant === 2) || !isUpright(o))) return { status: 'unsupported', unreachable: [], reachable: [], issues: [] };
  const targets = accessTargets(objects, { buildings });
  if (!targets.length) return { status: 'no-targets', unreachable: [], reachable: [], issues: [] };
  const world = createSpatialWorld(objects);
  const spawnAt = resolvePlayStart(objects, world, start);
  const markers = targets.flatMap(o => sideMarkers(o, o.pos[1] - o.size[1] / 2)).filter(m => {
    const y = m.pos[1] - .05;
    return Number.isFinite(world.floor(m.pos[0], m.pos[2], y)) && !world.blocked(m.pos[0], m.pos[2], y) && !world.dangerous(m.pos[0], m.pos[2], y);
  });
  const spawn = { id: '__access_spawn', role: 'spawn', type: 'box', pos: [spawnAt[0], spawnAt[1] + .05, spawnAt[2]], size: [.1, .1, .1], rot: [0, 0, 0] };
  const result = analyzeWalkability([...objects, spawn, ...markers]);
  if (!['checked', 'warning'].includes(result.status)) return { status: result.status, unreachable: [], reachable: [], issues: [] };
  const reached = new Set(result.reachable.map(p => p.to));
  const ids = new Set(markers.map(m => m.of));
  const reachable = targets.filter(o => markers.some(m => m.of === o.id && reached.has(m.id))).map(o => o.id);
  // A thing with no free side at all is a placement problem, reported by other checks; only a thing with a free side that cannot be reached is an access problem.
  const unreachable = targets.filter(o => ids.has(o.id) && !reachable.includes(o.id)).map(o => o.id);
  const name = id => objects.find(o => o.id === id)?.name || id;
  return { status: 'checked', start: spawnAt, reachable, unreachable,
    issues: unreachable.length ? [`入口側の開始点から ${unreachable.slice(0, 6).map(name).join('、')} の脇まで歩いて届きません。間を塞ぐ壁・柵には人が通れる幅2m以上の開口を設け、設備の周りに通る余白を残してください。`] : [] };
}

// A wall box cut at a doorway: the wall on each side plus a lintel above it, same surface, colour and thickness.
export function wallWithOpening(wall, at, width, height = 2.2) {
  const axis = wall.size[0] >= wall.size[2] ? 0 : 2, length = wall.size[axis];
  if (length < width + .8 || wall.size[1] <= height + .3 && wall.size[1] < 2.4) return null;
  const lo = Math.max(.4, Math.min(length - .4 - width, at - width / 2)), hi = lo + width;
  const part = (suffix, from, to, bottom, top) => {
    const local = axis === 0 ? [(from + to) / 2 - length / 2, 0] : [0, (from + to) / 2 - length / 2];
    const [x, z] = worldXZ(wall, local[0], local[1]);
    const size = [...wall.size]; size[axis] = to - from; size[1] = top - bottom;
    const base = wall.pos[1] - wall.size[1] / 2;
    return { ...wall, id: `${wall.id}__${suffix}`, name: `${wall.name || '壁'}${suffix === 'top' ? '（入口の上）' : ''}`, pos: [x, base + (bottom + top) / 2, z], size };
  };
  const pieces = [part('a', 0, lo, 0, wall.size[1]), part('b', hi, length, 0, wall.size[1])].filter(p => p.size[axis] >= .15);
  if (wall.size[1] - height >= .2) pieces.push(part('top', lo, hi, height, wall.size[1]));
  return pieces;
}

const distanceToSegment = (p, a, b) => {
  const d = [b[0] - a[0], b[1] - a[1]], len2 = d[0] * d[0] + d[1] * d[1] || 1;
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1]) / len2));
  return Math.hypot(p[0] - a[0] - d[0] * t, p[1] - a[1] - d[1] * t);
};

// Opens the walls that stand between the start and equipment nobody can reach. Nothing else moves.
export function openWallsForAccess(objects, { normalize = o => o, start = [0, 0, 0], validate = () => true } = {}) {
  const first = inspectFeatureAccess(objects, { start });
  if (first.status !== 'checked' || !first.unreachable.length) return { objects, changes: [], report: first };
  let current = objects, state = first;
  const changes = [];
  for (let round = 0; round < 4 && state.unreachable.length; round++) {
    const target = current.find(o => o.id === state.unreachable[0]);
    if (!target) break;
    const walls = current.filter(o => o.role === 'wall' && o.type === 'box' && isUpright(o) && finite(o.pos) && finite(o.size))
      .map(w => ({ w, d: distanceToSegment([w.pos[0], w.pos[2]], [state.start[0], state.start[2]], [target.pos[0], target.pos[2]]) })).sort((a, b) => a.d - b.d).slice(0, 6);
    let applied = false;
    for (const { w } of walls) {
      const axis = w.size[0] >= w.size[2] ? 0 : 2;
      // Where the line from the start to the equipment crosses the wall is the natural doorway; nearby positions follow.
      const local = worldXZ({ ...w, rot: [0, -(w.rot?.[1] || 0), 0], pos: [0, 0, 0] }, target.pos[0] - w.pos[0], target.pos[2] - w.pos[2]);
      const foot = (axis === 0 ? local[0] : local[1]) + w.size[axis] / 2;
      for (const width of OPENING_WIDTHS) for (const shift of [0, 1.5, -1.5, 3, -3]) {
        const pieces = wallWithOpening(w, foot + shift, width);
        if (!pieces?.length) continue;
        const candidate = normalize([...current.filter(o => o.id !== w.id), ...pieces]);
        if (!pieces.every(p => candidate.some(c => c.id === p.id))) continue;
        const after = inspectFeatureAccess(candidate, { start });
        if (after.status !== 'checked' || after.unreachable.length >= state.unreachable.length || !validate(candidate)) continue;
        current = candidate; state = after; applied = true;
        changes.push({ id: w.id, kind: 'wallOpening', reason: `${target.name || target.id}へ歩けなかったため、壁に幅${width}mの入口を設けた`, width, replacedBy: pieces.map(p => p.id) });
        break;
      }
      if (applied) break;
    }
    if (!applied) break;
  }
  return { objects: current, changes, report: state };
}


// 運べるか: 自転車のような長い物を手で押して（幅1.0m）入口の開始点から作業の設備の脇まで運べるかを、床の格子で確かめる。
// 人が通れる（歩行検査を通る）のに、幅が足りず運べない設備の名前を返す。作業台・修理スタンド・ろくろ・窯・レジ・カウンターを対象にする。
const WORK_EQUIPMENT = /作業台|修理スタンド|ろくろ|窯|レジ|カウンター|ペグボード/;
export function inspectCarryClearance(objects, { start = [0, 0, 0], width = 1.0 } = {}) {
  const ground = objects.find(o => o.role === 'ground' && o.type === 'box' && isUpright(o));
  if (!ground || objects.some(o => o.role === 'landform' || o.role === 'slope')) return { status: 'unsupported', narrow: [] };
  const world = createSpatialWorld(objects), spawn = resolvePlayStart(objects, world, start);
  const cell = .25, minX = ground.pos[0] - ground.size[0] / 2, minZ = ground.pos[2] - ground.size[2] / 2, nx = Math.ceil(ground.size[0] / cell), nz = Math.ceil(ground.size[2] / cell);
  if (nx * nz > 80000) return { status: 'limited', narrow: [] };
  const top = ground.pos[1] + ground.size[1] / 2, half = width / 2;
  const solids = objects.filter(o => o !== ground && o.type === 'box' && Array.isArray(o.pos) && !['corridor', 'path', 'platform', 'light', 'spawn', 'goal', 'checkpoint', 'plant', 'water', 'climb'].includes(o.role) && o.pos[1] - o.size[1] / 2 < top + .6 && o.pos[1] + o.size[1] / 2 > top + .3);
  const blocked = new Uint8Array(nx * nz);
  for (const o of solids) {
    const turned = Math.abs(Math.sin(o.rot?.[1] || 0)) > .7, sx = (turned ? o.size[2] : o.size[0]) / 2 + half, sz = (turned ? o.size[0] : o.size[2]) / 2 + half;
    for (let i = Math.max(0, Math.floor((o.pos[0] - sx - minX) / cell)); i <= Math.min(nx - 1, Math.floor((o.pos[0] + sx - minX) / cell)); i++) for (let j = Math.max(0, Math.floor((o.pos[2] - sz - minZ) / cell)); j <= Math.min(nz - 1, Math.floor((o.pos[2] + sz - minZ) / cell)); j++) blocked[i * nz + j] = 1;
  }
  // Walls keep the person away from the floor's edge by half the width as well.
  const at = (x, z) => [Math.floor((x - minX) / cell), Math.floor((z - minZ) / cell)];
  const free = (i, j) => i >= 0 && j >= 0 && i < nx && j < nz && !blocked[i * nz + j];
  const [si, sj] = at(spawn[0], spawn[2]);
  const seen = new Uint8Array(nx * nz), queue = [];
  // The start itself may sit beside an obstacle: the nearest free cell within 1.5 m is used.
  for (let r = 0; r <= 6 && !queue.length; r++) for (let di = -r; di <= r; di++) for (let dj = -r; dj <= r; dj++) if (!queue.length && free(si + di, sj + dj)) { queue.push([si + di, sj + dj]); seen[(si + di) * nz + sj + dj] = 1; }
  for (let k = 0; k < queue.length; k++) { const [i, j] = queue[k]; for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = i + di, b = j + dj; if (free(a, b) && !seen[a * nz + b]) { seen[a * nz + b] = 1; queue.push([a, b]); } } }
  const targets = objects.filter(o => o.role === 'prop' && o.type === 'box' && !o.attachment && !o.modelGrounding && WORK_EQUIPMENT.test(String(o.name || '')) && Math.max(o.size[0], o.size[2]) >= .6);
  const narrow = targets.filter(o => {
    const reach = Math.max(o.size[0], o.size[2]) / 2 + half + 1.2;
    for (let i = Math.max(0, Math.floor((o.pos[0] - reach - minX) / cell)); i <= Math.min(nx - 1, Math.floor((o.pos[0] + reach - minX) / cell)); i++) for (let j = Math.max(0, Math.floor((o.pos[2] - reach - minZ) / cell)); j <= Math.min(nz - 1, Math.floor((o.pos[2] + reach - minZ) / cell)); j++) if (seen[i * nz + j]) return false;
    return true;
  }).map(o => o.name || o.id);
  return { status: 'checked', width, narrow, checked: targets.length };
}
