import { isUpright, surfaceTop } from './spatialGeometry.js';
import { localRepairDisabled } from './localRepairSwitch.js';

// 起伏の場面で、建物・目印・設備が地形の中へ埋まっているとき、地形の表面へ持ち上げる。
// AIは平らな地面を前提に高さを書くので、後から丘や平場が持ち上がった所では、主役が上の数mだけを残して埋まる（風車小屋が平場に8m埋まった実例）。
// 位置・大きさ・向きは変えず、高さだけを、足元の下端が表面に合うまで上げる。木・草・岩・道・床・壁は対象外。
const ROLES = new Set(['building', 'landmark', 'tower', 'prop', 'vehicle']);
const BURIED = .5;

export function raiseBuriedOnTerrain(objects, { validate = () => true } = {}) {
  if (localRepairDisabled() || !Array.isArray(objects)) return { objects, changes: [] };
  const terrain = objects.find(o => o.id === '__generated_terrain');
  if (!terrain) return { objects, changes: [] };
  let current = objects;
  const changes = [];
  for (const o of objects) {
    if (!ROLES.has(o.role) || o.type !== 'box' || o.attachment || o.modelGrounding || o.customModelUrl || !isUpright(o) || !Array.isArray(o.pos) || !Array.isArray(o.size)) continue;
    // 床・段・橋の上に置いた物（足元が別の物の上面）は対象外: 足元が地形の下にあるときだけ。
    const top = surfaceTop(terrain, o.pos[0], o.pos[2]);
    if (!Number.isFinite(top)) continue;
    const bottom = o.pos[1] - o.size[1] / 2, buried = top - bottom;
    if (buried < BURIED) continue;
    const moved = { ...o, pos: [o.pos[0], +(top + o.size[1] / 2).toFixed(3), o.pos[2]] };
    const candidate = current.map(x => x.id === o.id ? moved : x);
    if (!validate(candidate)) continue;
    current = candidate;
    changes.push({ id: o.id, reason: `${o.id}の足元が地形より${buried.toFixed(1)}m低く、地形の中へ埋まっていたため、地形の表面へ持ち上げた（位置・大きさ・向きは変更なし）` });
  }
  return { objects: current, changes };
}
