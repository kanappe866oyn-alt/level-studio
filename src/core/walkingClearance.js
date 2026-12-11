import { entranceSpots } from './stagePresentation.js';
import { shellFloor } from './stageShell.js';
import { boxesOverlap, isUpright } from './spatialGeometry.js';
import { localRepairDisabled } from './localRepairSwitch.js';

// 通る帯を空ける: 共用通路の帯の上や、入口の正面（幅1.6m×奥行5m）に立つ物（椅子・棚・箱）を、帯の外の最寄りの空きへ動かす。
// 物の種類・大きさ・向きは変えない。床の上に立つ小物・家具だけを、検査に通るときだけ動かす。入口の正面の棚は、動かした後に向きを部屋へ合わせ直す。
const MOVABLE = new Set(['prop', 'paper']);
const STEP = .25, MAX_SLIDE = 6, CONE = { width: 1.6, length: 5 };

const strip = (o, width, length, centre, yaw) => ({ pos: [centre[0], 1, centre[1]], size: [length, 2, width], rot: [0, yaw, 0] });

function zonesOf(objects, floor) {
  const zones = [];
  for (const o of objects) {
    if (!['corridor', 'path'].includes(o.role) || o.type !== 'box' || !isUpright(o) || o.size[1] > .3) continue;
    const length = Math.max(o.size[0], o.size[2]), width = Math.min(o.size[0], o.size[2]);
    if (length < 3 || length < 1.5 * width) continue;
    // The strip itself, a little wider than the board, as the person walks it.
    zones.push({ kind: 'route', id: o.id, box: { ...o, pos: [o.pos[0], 1, o.pos[2]], size: [o.size[0] + (o.size[0] >= o.size[2] ? 0 : .8), 2, o.size[2] + (o.size[0] >= o.size[2] ? .8 : 0)] }, lateral: o.size[0] >= o.size[2] ? [0, 1] : [1, 0] });
  }
  if (floor) for (const spot of entranceSpots(objects)) {
    const inward = Math.abs(floor.pos[0] - spot[0]) > Math.abs(floor.pos[2] - spot[2]) ? [Math.sign(floor.pos[0] - spot[0]), 0] : [0, Math.sign(floor.pos[2] - spot[2])];
    if (!inward[0] && !inward[1]) continue;
    const along = Math.abs(inward[0]) > 0;
    zones.push({ kind: 'entrance', id: 'entrance', inward, box: strip(null, CONE.width, CONE.length, [spot[0] + inward[0] * (CONE.length / 2 + .6), spot[2] + inward[1] * (CONE.length / 2 + .6)], along ? 0 : Math.PI / 2), lateral: along ? [0, 1] : [1, 0] });
    zones[zones.length - 1].box.size = along ? [CONE.length, 2, CONE.width] : [CONE.width, 2, CONE.length];
    zones[zones.length - 1].box.rot = [0, 0, 0];
  }
  return zones;
}

export function clearWalkingZones(objects, { normalize = x => x, validate = () => true, aimed = new Set() } = {}) {
  if (localRepairDisabled() || !Array.isArray(objects)) return { objects, changes: [] };
  const floor = shellFloor(objects);
  const ground = objects.find(o => o.role === 'ground' && o.type === 'box' && isUpright(o));
  if (!ground) return { objects, changes: [] };
  const groundTop = ground.pos[1] + ground.size[1] / 2, span = { minX: ground.pos[0] - ground.size[0] / 2 + .3, maxX: ground.pos[0] + ground.size[0] / 2 - .3, minZ: ground.pos[2] - ground.size[2] / 2 + .3, maxZ: ground.pos[2] + ground.size[2] / 2 - .3 };
  const zones = zonesOf(objects, floor);
  if (!zones.length) return { objects, changes: [] };
  let current = objects;
  const changes = [];
  const inZone = (o, extra = 0) => zones.find(z => boxesOverlap({ ...o, size: [o.size[0] + extra, o.size[1], o.size[2] + extra] }, z.box));
  for (const o of objects) {
    if (!MOVABLE.has(o.role) || o.type !== 'box' || o.customModelUrl || o.attachment || o.modelGrounding || o.surface || aimed.has(o.id) || !isUpright(o) || Math.abs(o.pos[1] - o.size[1] / 2 - groundTop) > .12) continue;
    const live = current.find(x => x.id === o.id);
    const zone = inZone(live);
    if (!zone) continue;
    // On a shared route only small things (a chair, a pump, a sign) are moved: the places the route leads to (a fire pit, a workbench, a parking bay) stay.
    // In front of an entrance, shelves, registers, racks, signs and the things people leave there are moved; the main equipment (a workbench, a stand, a kiln) is not.
    const label = String(live.name || '');
    const small = Math.max(live.size[0], live.size[2]) <= 1.0;
    if (zone.kind === 'route' ? !small : (!/棚|陳列|レジ|ラック|ペグボード|看板|標識|自転車|空気入れ|椅子|チェア|ベンチ|箱/.test(label) || /作業台|スタンド|窯|炉|カウンター/.test(label))) continue;
    const others = current.filter(x => x.id !== live.id && x.role !== 'ground' && x.role !== 'corridor' && x.role !== 'path' && x.role !== 'platform' && x.type === 'box');
    let moved = null;
    // Sideways first; for the line in front of an entrance, deeper into the room (past the line) when no side is free.
    const slides = [...Array.from({ length: Math.round(MAX_SLIDE / STEP) }, (_, k) => k + 1).flatMap(step => [1, -1].map(sign => [zone.lateral[0] * sign * step * STEP, zone.lateral[1] * sign * step * STEP])),
      ...(zone.inward ? Array.from({ length: 28 }, (_, k) => [zone.inward[0] * (k + 1) * STEP, zone.inward[1] * (k + 1) * STEP]) : [])];
    search: for (const [dx, dz] of slides) {
      const x = live.pos[0] + dx, z = live.pos[2] + dz;
      if (x < span.minX || x > span.maxX || z < span.minZ || z > span.maxZ) continue;
      const trial = { ...live, pos: [x, live.pos[1], z] };
      if (inZone(trial, .3) || others.some(other => boxesOverlap({ ...trial, size: [trial.size[0] + .2, trial.size[1], trial.size[2] + .2] }, other))) continue;
      moved = trial; break search;
    }
    if (!moved) continue;
    const candidate = normalize(current.map(x => x.id === live.id ? moved : x));
    const after = candidate.find(x => x.id === live.id);
    if (!after || after.pos.some((v, i) => Math.abs(v - moved.pos[i]) > .001) || !validate(candidate)) continue;
    current = candidate;
    changes.push({ id: live.id, kind: 'clearedWalkingZone', reason: `${live.name || live.id}が${zone.kind === 'entrance' ? '入口の正面' : '共用通路の帯'}に立っていたため、横の空きへ${Math.hypot(moved.pos[0] - live.pos[0], moved.pos[2] - live.pos[2]).toFixed(2)}m動かした（種類・大きさ・向きは変更なし）`, before: { pos: live.pos }, after: { pos: moved.pos } });
  }
  return changes.length ? { objects: current, changes } : { objects, changes: [] };
}
