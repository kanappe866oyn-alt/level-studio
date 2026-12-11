import { getNativeModelOrientation } from './nativeModelFacing.js';
import { getModelInfo } from './modelLibrary.js';
import { localRepairDisabled } from './localRepairSwitch.js';
import { footprintContains, isUpright, getBounds } from './spatialGeometry.js';
import { isGeneratedPrimitive } from './generatedSurface.js';

// 商品面・作業面を部屋の開いた側へ向ける。
// 棚・陳列台・カウンター・作業台・ペグボードなど「正面を人に見せる」モデルが、壁や他の物に正面を向けたままのとき、
// 正面が開いている向き（直角4方向のうち、人が立てる余白が2m以上ある向き。入口・通路に近い向きを優先）へ回す。
// 位置・大きさは変えない。AIが回した物・向きを指定した物（facingTargetId）・卓上の物は触らず、回した後の検査に通らなければ元に戻す。
const FRONT_PRESENTING = /棚|陳列|売り台|売り場|カウンター|レジ|ペグボード|ショーケース|ケース|屋台|黒板|ラック|ワゴン|作業台|収納|キャビネット|暖炉|窯|コンロ|ストーブ|スタンド|台$/;
const OPEN_ENOUGH = 2, REACH = 6, STEP = .1;
const SOLID_SKIP = new Set(['ground', 'platform', 'corridor', 'path', 'light', 'spawn', 'goal', 'checkpoint', 'exit', 'water', 'plant', 'room', 'window']);

const dirs = [[0, 1], [1, 0], [0, -1], [-1, 0]];

// How far a person could stand in front of the model's side (towards dir), before a wall or another thing, or the floor's edge.
function openDistance(o, dir, solids, floorBox) {
  const reach = Math.abs(dir[0]) > 0 ? o.size[0] / 2 : o.size[2] / 2;
  for (let d = reach + .1; d <= reach + REACH; d += STEP) {
    const x = o.pos[0] + dir[0] * d, z = o.pos[2] + dir[1] * d;
    if (floorBox && (x < floorBox.minX || x > floorBox.maxX || z < floorBox.minZ || z > floorBox.maxZ)) return d - reach - .1;
    if (solids.some(s => footprintContains(s, x, z))) return d - reach - .1;
  }
  return REACH;
}

export function faceModelsToRoom(objects, { raw = [], normalize = x => x, validate = () => true } = {}) {
  if (localRepairDisabled() || !Array.isArray(objects)) return { objects, changes: [] };
  const ground = objects.find(o => o.role === 'ground' && o.type === 'box');
  const floorBox = ground && isUpright(ground) ? getBounds(ground) : null;
  const aimed = new Set(raw.filter(o => o?.facingTargetId !== undefined).map(o => o.id));
  const ways = objects.filter(o => (o.role === 'corridor' || o.role === 'path') && o.type === 'box' && Array.isArray(o.pos));
  let current = objects;
  const changes = [];
  for (const o of objects) {
    if (o.role !== 'prop' || o.type !== 'box' || aimed.has(o.id) || o.customModelUrl || o.surface || o.attachment || o.modelGrounding || isGeneratedPrimitive(o) || !isUpright(o) || Math.abs(o.rot?.[1] || 0) > 1e-6) continue;
    const orientation = getNativeModelOrientation(o.role, o.variant), info = getModelInfo(o.role, o.variant);
    if (!orientation || !FRONT_PRESENTING.test(String(info?.label || ''))) continue;
    const live = current.find(x => x.id === o.id);
    // Walls and large things block a side; a small accessory in front (a scale, a tray, a pot) is part of the place, not a wall.
    const solids = current.filter(x => x.id !== o.id && !SOLID_SKIP.has(x.role) && x.type === 'box' && Array.isArray(x.pos) && isUpright(x) && (x.role === 'wall' || x.role === 'building' || (Math.max(x.size[0], x.size[2]) >= 1.2 && x.size[1] >= 1)));
    // Only inside a room or against other things: a free-standing thing in the open has no wrong side.
    const front = [Math.sin(orientation.frontYaw), Math.cos(orientation.frontYaw)];
    const frontOpen = openDistance(live, front, solids, floorBox);
    if (frontOpen >= OPEN_ENOUGH) continue;
    const options = dirs.map(dir => ({ dir, open: openDistance(live, dir, solids, floorBox) })).filter(c => c.open >= OPEN_ENOUGH);
    if (!options.length) continue;
    // Towards the nearest way (an aisle, a path) when there is one, else the most open side.
    const nearestWay = ways.length ? ways.reduce((best, w) => { const d = Math.hypot(w.pos[0] - live.pos[0], w.pos[2] - live.pos[2]); return !best || d < best.d ? { w, d } : best; }, null) : null;
    const score = c => c.open + (nearestWay ? 3 * ((nearestWay.w.pos[0] - live.pos[0]) * c.dir[0] + (nearestWay.w.pos[2] - live.pos[2]) * c.dir[1]) / Math.max(1, nearestWay.d) : 0);
    const best = options.reduce((a, c) => score(c) > score(a) ? c : a);
    const yaw = Math.atan2(best.dir[0], best.dir[1]) - orientation.frontYaw, turn = +Math.atan2(Math.sin(yaw), Math.cos(yaw)).toFixed(4);
    const rotated = current.map(x => x.id === o.id ? { ...x, rot: [0, turn === -3.1416 ? 3.1416 : turn, 0] } : x);
    const candidate = normalize(rotated);
    const after = candidate.find(x => x.id === o.id);
    if (!after || after.pos.some((v, i) => Math.abs(v - o.pos[i]) > .001) || !validate(candidate)) continue;
    current = candidate;
    changes.push({ id: o.id, kind: 'faceOpenSide', reason: `${o.name || o.id}の正面が壁・他の物（手前の余白${frontOpen.toFixed(1)}m）を向いていたため、人が立てる余白${best.open.toFixed(1)}mのある側へ正面を回した（位置・大きさは変更なし）`, before: { rot: o.rot || [0, 0, 0] }, after: { rot: after.rot } });
  }
  return changes.length ? { objects: current, changes } : { objects, changes: [] };
}
