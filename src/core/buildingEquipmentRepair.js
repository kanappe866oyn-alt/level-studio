import { boxesOverlap, getBounds, isUpright, surfaceTop } from './spatialGeometry.js';
import { localRepairDisabled } from './localRepairSwitch.js';

// 建物の外観モデルが床の上の設備（干し草の俵・水飲み場・作業台）を中に閉じ込めたとき、設備を建物のすぐ外の最寄りの空きへ出す。
// 外観だけの建物の中は歩けないので、設備は外側（建物の縁から0.8m）に立たせる。種類・大きさ・向きは変えず、地面（または地形）の高さへ接地し直す。
// 動かした後の検査に通るときだけ採用する。内部を歩く依頼（床・壁・開口で組んだ建物）には使わない（その建物は箱ではなく壁で作られる）。
const EQUIPMENT = new Set(['prop', 'vehicle']);

export function moveEquipmentOutOfBuildings(objects, { normalize = x => x, validate = () => true } = {}) {
  if (localRepairDisabled() || !Array.isArray(objects)) return { objects, changes: [] };
  const buildings = objects.filter(o => o.role === 'building' && o.type === 'box' && !o.customModelUrl && isUpright(o) && Array.isArray(o.pos));
  if (!buildings.length) return { objects, changes: [] };
  const terrain = objects.find(o => o.id === '__generated_terrain');
  const ground = objects.find(o => o.role === 'ground' && o.type === 'box' && isUpright(o));
  const floorAt = (x, z) => terrain ? surfaceTop(terrain, x, z) : ground ? surfaceTop(ground, x, z) : null;
  let current = objects;
  const changes = [];
  for (const o of objects) {
    if (!EQUIPMENT.has(o.role) || o.type !== 'box' || o.attachment || o.modelGrounding || o.customModelUrl || !isUpright(o) || !Array.isArray(o.pos)) continue;
    const live = current.find(x => x.id === o.id), building = buildings.find(b => boxesOverlap(b, live));
    if (!building) continue;
    const bb = getBounds(building), hx = live.size[0] / 2, hz = live.size[2] / 2, gap = .8;
    const spots = [];
    for (const [x, z] of [[null, bb.maxZ + hz + gap], [null, bb.minZ - hz - gap], [bb.maxX + hx + gap, null], [bb.minX - hx - gap, null]]) {
      for (let k = 0; k <= 8; k++) for (const sign of k ? [1, -1] : [1]) {
        const along = sign * k;
        spots.push(x === null ? [building.pos[0] + along, z] : [x, building.pos[2] + along]);
      }
    }
    const others = current.filter(x => x.id !== live.id && x.role !== 'ground' && x.id !== '__generated_terrain' && x.type === 'box' && x.size[1] > .3);
    const ranked = spots.map(([x, z]) => ({ x, z, d: Math.hypot(x - live.pos[0], z - live.pos[2]) })).sort((a, b) => a.d - b.d);
    for (const { x, z } of ranked) {
      const top = floorAt(x, z);
      if (!Number.isFinite(top)) continue;
      const trial = { ...live, pos: [x, top + live.size[1] / 2, z] };
      if (others.some(other => boxesOverlap({ ...trial, size: [trial.size[0] + .3, trial.size[1], trial.size[2] + .3] }, other))) continue;
      const candidate = normalize(current.map(q => q.id === live.id ? trial : q));
      const after = candidate.find(q => q.id === live.id);
      if (!after || !validate(candidate)) continue;
      current = candidate;
      changes.push({ id: live.id, kind: 'equipmentMovedOutOfBuilding', reason: `${live.name || live.id}が建物${building.id}の外観の中に閉じ込められていたため、建物のすぐ外の最寄りの空きへ出した（種類・大きさ・向きは変更なし）`, before: { pos: live.pos }, after: { pos: after.pos } });
      break;
    }
  }
  return changes.length ? { objects: current, changes } : { objects, changes: [] };
}
