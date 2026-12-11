import REGISTERED_LIBRARY from '../data/model_library.json' with { type: 'json' };
import { getModelDefault } from './modelCatalog.js';
import { boxesOverlap, surfaceTop } from './spatialGeometry.js';
import { localRepairDisabled } from './localRepairSwitch.js';

// 道の始点の門: 依頼に「門」「ゲート」があり、起伏の道が麓から始まるとき、道幅の両脇に門柱を一本ずつ対で立てる。
// 道そのものは塞がない（柱は道幅＋両側0.7mの外）。地形の表面に接地し、既存の物と重なる柱は立てない。
const POST_LABEL = '石の台に立つ木の門柱';
export function addRoadGate(objects, { paths = [], request = '' } = {}) {
  if (localRepairDisabled() || !/門|ゲート/.test(String(request).normalize('NFKC'))) return { objects, changes: [] };
  const terrain = objects.find(o => o.id === '__generated_terrain');
  const entry = Object.entries(REGISTERED_LIBRARY).find(([key, info]) => key.startsWith('prop/') && info.label === POST_LABEL);
  if (!terrain || !entry || objects.some(o => o.role === 'prop' && `prop/${o.variant}` === entry[0])) return { objects, changes: [] };
  const usable = paths.filter(p => Array.isArray(p.points) && p.points.length > 1 && p.points.every(q => Number.isFinite(q.x) && Number.isFinite(q.z)));
  if (!usable.length) return { objects, changes: [] };
  const road = usable.reduce((a, b) => (b.points[0].height ?? 0) < (a.points[0].height ?? 0) ? b : a);
  const [a, b] = road.points, length = Math.hypot(b.x - a.x, b.z - a.z) || 1, d = [(b.x - a.x) / length, (b.z - a.z) / length];
  const variant = Number(entry[0].split('/')[1]), size = getModelDefault('prop', variant)?.size;
  if (!size) return { objects, changes: [] };
  const offset = (Number.isFinite(road.width) ? road.width : 3) / 2 + .7;
  const posts = [-1, 1].map((side, i) => {
    const x = a.x + d[0] * 1.2 - d[1] * side * offset, z = a.z + d[1] * 1.2 + d[0] * side * offset, top = surfaceTop(terrain, x, z);
    return Number.isFinite(top) ? { id: `gate_post_${i}`, name: '門柱', role: 'prop', variant, type: 'box', material: 0, color: null, pos: [x, top + size[1] / 2, z], size: [...size], rot: [0, Math.atan2(d[0], d[1]), 0] } : null;
  });
  if (posts.some(p => !p) || posts.some(p => objects.some(o => o.role !== 'ground' && o.id !== '__generated_terrain' && Array.isArray(o.pos) && boxesOverlap(p, o)))) return { objects, changes: [] };
  // Where the stage already has fence panels, the fence is continued from each post away from the road (three panels a side), so the posts are part of the line.
  const panel = objects.find(o => o.role === 'barrier' && o.type === 'box' && /柵|フェンス/.test(String(o.name || '')) && Array.isArray(o.size) && Number.isInteger(o.variant));
  const wings = [];
  if (panel) {
    const along = Math.max(panel.size[0], panel.size[2]);
    [-1, 1].forEach((side, i) => {
      for (let k = 1; k <= 3; k++) {
        const reach = offset + .4 + along * (k - .5), x = a.x + d[0] * 1.2 - d[1] * side * reach, z = a.z + d[1] * 1.2 + d[0] * side * reach, top = surfaceTop(terrain, x, z);
        if (!Number.isFinite(top)) break;
        const wing = { ...panel, id: `gate_fence_${i}_${k}`, pos: [x, top + panel.size[1] / 2, z], rot: [0, Math.atan2(d[0], d[1]) + Math.PI / 2, 0] };
        if ([...objects, ...posts, ...wings].some(o => o.role !== 'ground' && o.id !== '__generated_terrain' && Array.isArray(o.pos) && boxesOverlap({ ...wing, size: [wing.size[0] * .9, wing.size[1], wing.size[2] * .9] }, o))) break;
        wings.push(wing);
      }
    });
  }
  return { objects: [...objects, ...posts, ...wings], changes: [{ kind: 'roadGatePosts', ids: [...posts, ...wings].map(p => p.id), reason: `依頼の「門」に合わせ、道の始点の両脇に門柱を一本ずつ対で立てた（道は塞がない）${wings.length ? `。既存の柵をそれぞれ外側へ${wings.length / 2}枚ずつ続けた` : ''}` }] };
}
