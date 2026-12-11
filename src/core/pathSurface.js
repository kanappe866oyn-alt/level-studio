import { isUpright, surfaceTop } from './spatialGeometry.js';
import { localRepairDisabled } from './localRepairSwitch.js';

// 地面に埋もれて見えない通路: 通路の板の上面が地面の上面と同じか低いと、描画では地面しか見えない。
// 平らな地面の上の通路・歩く帯の箱を、上面が地面より4cm高くなるまで持ち上げる（位置のxz・大きさは変えない）。起伏地形は対象外。
const PATH_ROLES = new Set(['path', 'corridor']);
const LIFT_TO = .04, TOLERANCE = .02;

export function raiseBuriedPaths(objects) {
  if (localRepairDisabled() || !Array.isArray(objects)) return { objects, changes: [] };
  if (objects.some(o => o.role === 'landform' || o.id === '__generated_terrain')) return { objects, changes: [] };
  const grounds = objects.filter(o => o.role === 'ground' && o.type === 'box' && isUpright(o) && Array.isArray(o.pos) && Array.isArray(o.size));
  if (!grounds.length) return { objects, changes: [] };
  const changes = [];
  const next = objects.map(o => {
    if (!PATH_ROLES.has(o.role) || o.type !== 'box' || !isUpright(o) || !Array.isArray(o.pos) || !Array.isArray(o.size)) return o;
    const top = o.pos[1] + o.size[1] / 2;
    const level = Math.max(...grounds.map(g => surfaceTop(g, o.pos[0], o.pos[2])).filter(Number.isFinite), -Infinity);
    if (!Number.isFinite(level) || top >= level + TOLERANCE || top < level - .5) return o;
    const lift = +(level + LIFT_TO - top).toFixed(3);
    changes.push({ kind: 'pathRaised', objectId: o.id, reason: `${o.id}の上面（高さ${top.toFixed(2)}m）が地面の上面（${level.toFixed(2)}m）と同じか低く、埋もれて見えなかったため、${lift}m持ち上げた`, before: { y: o.pos[1] }, after: { y: +(o.pos[1] + lift).toFixed(3) } });
    return { ...o, pos: [o.pos[0], +(o.pos[1] + lift).toFixed(3), o.pos[2]] };
  });
  return changes.length ? { objects: next, changes } : { objects, changes: [] };
}

// A ramp the model draws on a generated hill in plain green reads as a green block lying on a green slope, not as the way up.
// In a hill stage its colour becomes the colour of earth, like the roads of that terrain. Size, position and rotation do not change.
const EARTH = '#bfae88';
const greenish = hex => { const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(String(hex || '')); if (!m) return false; const [r, g, b] = m.slice(1).map(v => parseInt(v, 16)); return g > r * 1.1 && g > b * 1.3; };
export function earthenSlopes(objects) {
  if (localRepairDisabled() || !Array.isArray(objects) || !objects.some(o => o.id === '__generated_terrain')) return { objects, changes: [] };
  const changes = [];
  const next = objects.map(o => {
    if (o.role !== 'slope' || o.spatialAppearance || o.customModelUrl || !greenish(o.color)) return o;
    changes.push({ kind: 'slopeEarthColour', objectId: o.id, reason: `${o.id}（坂）が丘と同じ緑で、道として見えなかったため、道の土の色にした`, before: { color: o.color }, after: { color: EARTH } });
    return { ...o, color: EARTH };
  });
  return changes.length ? { objects: next, changes } : { objects, changes: [] };
}

// 小さな場所に、依頼が名指ししない高い目印（海辺と聞いて入った灯台）が建つと、そこが主役に見える。
// 「小さな」と言う依頼で、高さ9m以上かつ他の物の中央値の3倍以上で、名前・モデル名・別名が依頼に出てこない物を外す（外すのはその1つだけ）。
const SMALL_PLACE = /小さな|小さい|小さめ|こぢんまり|ミニ|ささやか/;
const GENERIC = new Set(['建物', '設備', '施設', '場所']);
export function unrequestedTallLandmarks(objects, request, labelsOf = () => []) {
  if (localRepairDisabled() || !Array.isArray(objects) || !SMALL_PLACE.test(String(request || '').normalize('NFKC'))) return { objects, changes: [] };
  const text = String(request).normalize('NFKC').toLowerCase();
  const content = objects.filter(o => !['ground', 'landform', 'wall', 'water', 'light', 'path', 'corridor', 'platform', 'spawn', 'goal', 'checkpoint'].includes(o.role) && Array.isArray(o.size));
  const heights = content.map(o => o.size[1]).sort((a, b) => a - b), median = heights.length ? heights[Math.floor(heights.length / 2)] : 0;
  const drop = content.filter(o => {
    if (o.size[1] < 9 || o.size[1] < 3 * median || !['prop', 'landmark', 'tower', 'building'].includes(o.role)) return false;
    const names = [o.name, ...labelsOf(o)].filter(s => typeof s === 'string' && s.trim().length >= 2 && !GENERIC.has(s.trim())).map(s => s.normalize('NFKC').toLowerCase());
    return !names.some(n => text.includes(n));
  });
  if (!drop.length) return { objects, changes: [] };
  const ids = new Set(drop.map(o => o.id));
  return { objects: objects.filter(o => !ids.has(o.id)), changes: drop.map(o => ({ kind: 'unrequestedLandmarkDropped', objectId: o.id, reason: `「小さな」場所の依頼に、名指しされていない高さ${o.size[1].toFixed(1)}mの${o.name || o.role}があり、主役に見えてしまうため外した`, before: { pos: o.pos, size: o.size } })) };
}
