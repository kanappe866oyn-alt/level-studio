import { surfaceTop } from './spatialGeometry.js';
import { PLAYER_EYE_HEIGHT } from './worldScale.js';

// 起伏の場面（生成した地形と道）の確認視点。入口・休憩地点・高台を、道そのものから作る。
// 入口: 道の始点の少し先に立ち、道の終点にある主役（建物・目印）か、見える先の道の曲がり角を向く。
// 休憩地点: 道のおよそ半分の所から、終点の主役を向く。
// 高台: 道の終点の手前から、来た道と景色を見下ろす。
// どの視点も、地形の高さに立ち、視線が地形・建物・岩・幹に遮られないものだけを返す（座標はAIが決めない）。
const SAMPLES = 28;

function roadOf(rationale) {
  const paths = rationale?.terrain_compilation?.source?.paths;
  if (!Array.isArray(paths)) return null;
  const usable = paths.filter(p => Array.isArray(p.points) && p.points.length > 1 && p.points.every(q => Number.isFinite(q.x) && Number.isFinite(q.z)));
  if (!usable.length) return null;
  // 麓（いちばん低い所）から始まる道を、主な道として使う。
  return usable.reduce((a, b) => (b.points[0].height ?? 0) < (a.points[0].height ?? 0) ? b : a).points;
}

const along = (points, fraction) => {
  const lengths = points.slice(1).map((p, i) => Math.hypot(p.x - points[i].x, p.z - points[i].z));
  let remaining = lengths.reduce((a, b) => a + b, 0) * fraction;
  for (let i = 0; i < lengths.length; i++) {
    if (remaining <= lengths[i] || i === lengths.length - 1) {
      const t = lengths[i] ? Math.min(1, remaining / lengths[i]) : 0;
      return [points[i].x + (points[i + 1].x - points[i].x) * t, points[i].z + (points[i + 1].z - points[i].z) * t];
    }
    remaining -= lengths[i];
  }
  return [points.at(-1).x, points.at(-1).z];
};

// 線分と、軸に沿った箱（回転は無視した外接）の交差。
function hitsBox(a, b, centre, size) {
  let lo = 0, hi = 1;
  for (let k = 0; k < 3; k++) {
    const d = b[k] - a[k], min = centre[k] - size[k] / 2, max = centre[k] + size[k] / 2;
    if (Math.abs(d) < 1e-9) { if (a[k] < min || a[k] > max) return false; continue; }
    let t0 = (min - a[k]) / d, t1 = (max - a[k]) / d;
    if (t0 > t1) [t0, t1] = [t1, t0];
    lo = Math.max(lo, t0); hi = Math.min(hi, t1);
    if (lo > hi) return false;
  }
  return true;
}

export function terrainSightClear(objects, from, to, ignoreId = null) {
  const terrain = objects.find(o => o.id === '__generated_terrain');
  if (!terrain) return false;
  for (let i = 1; i < SAMPLES; i++) {
    const t = i / SAMPLES, x = from[0] + (to[0] - from[0]) * t, y = from[1] + (to[1] - from[1]) * t, z = from[2] + (to[2] - from[2]) * t;
    const top = surfaceTop(terrain, x, z);
    if (Number.isFinite(top) && top > y - .15) return false;
  }
  for (const o of objects) {
    if (o.id === ignoreId || !Array.isArray(o.pos) || !Array.isArray(o.size)) continue;
    // 木と草は、幹・茎の細い箱だけを遮りとして数える（枝葉は透けて見える）。
    // 幹は細い箱、樹冠は幅の6割・高さの4割の箱（枝葉の隙間は透けるが、真正面の樹冠は主役を隠す）。
    if (o.role === 'tree') {
      const trunk = hitsBox(from, to, [o.pos[0], o.pos[1] - o.size[1] * .2, o.pos[2]], [Math.min(.9, o.size[0] * .25), o.size[1] * .6, Math.min(.9, o.size[2] * .25)]);
      if (trunk || hitsBox(from, to, [o.pos[0], o.pos[1] + o.size[1] * .22, o.pos[2]], [o.size[0] * .6, o.size[1] * .4, o.size[2] * .6])) return false;
      continue;
    }
    if (!['building', 'landmark', 'rock', 'barrier', 'prop', 'vehicle'].includes(o.role)) continue;
    // 見えた先の主役自身は遮りにしない。目標が箱の中に入る場合は、その箱を除く。
    if (hitsBox(from, to, o.pos, o.size)) return false;
  }
  return true;
}

export function terrainViews(objects, rationale) {
  const terrain = objects.find(o => o.id === '__generated_terrain');
  const road = terrain && roadOf(rationale);
  if (!road) return [];
  const end = road.at(-1);
  const standAt = (x, z) => { const top = surfaceTop(terrain, x, z); return Number.isFinite(top) ? [x, top, z] : null; };
  // 道の終点の主役: 終点に近い建物・目印を優先し、なければ背の高い目印。
  // 建物・目印・塔がなければ、終点の近くの大きな設備（祠の本殿・東屋など、高さ2.5m以上か床面積6㎡以上）を主役にする。
  const sized = o => Array.isArray(o.pos) && Array.isArray(o.size);
  const nearEnd = list => list.filter(o => sized(o) && Math.hypot(o.pos[0] - end.x, o.pos[2] - end.z) <= 16)
    .sort((a, b) => Math.hypot(a.pos[0] - end.x, a.pos[2] - end.z) - Math.hypot(b.pos[0] - end.x, b.pos[2] - end.z))[0] || null;
  const focus = nearEnd(objects.filter(o => ['building', 'landmark', 'tower'].includes(o.role)))
    || objects.filter(o => o.role === 'prop' && sized(o) && (o.size[1] >= 2.5 || o.size[0] * o.size[2] >= 6) && Math.hypot(o.pos[0] - end.x, o.pos[2] - end.z) <= 16)
      .sort((a, b) => b.size[1] * b.size[0] * b.size[2] - a.size[1] * a.size[0] * a.size[2])[0] || null;
  const subjectPoint = focus ? [focus.pos[0], focus.pos[1] - focus.size[1] * .1, focus.pos[2]] : null;

  // 立つ位置は、指定の割合の少し前後（道の上）も試す。主役を向く視点は、主役の左右の縁も見えること（木の枝葉が片側を覆わない）。
  const make = (kind, label, fraction, candidates, nudges = [0, .015, .03, -.015, .05]) => {
    for (const point of candidates) for (const nudge of nudges) {
      const [x, z] = along(road, Math.max(0, Math.min(1, fraction + nudge))), feet = standAt(x, z);
      if (!feet || !point) continue;
      const position = [feet[0], feet[1] + PLAYER_EYE_HEIGHT, feet[2]];
      if (Math.hypot(point[0] - position[0], point[2] - position[2]) < 3) continue;
      // 目標は、視線がほぼ水平に近い向きに（上向き・下向きは最大でも約25度）。
      const run = Math.hypot(point[0] - position[0], point[2] - position[2]);
      const dy = Math.max(-run * .45, Math.min(run * .45, point[1] - position[1]));
      const target = [point[0], position[1] + dy, point[2]];
      const edges = point === subjectPoint ? [-1, 1].map(side => { const a = Math.atan2(point[0] - position[0], point[2] - position[2]), half = Math.min(3, Math.max(focus.size[0], focus.size[2]) * .4); return [point[0] + Math.cos(a) * half * side, target[1], point[2] - Math.sin(a) * half * side]; }) : [];
      if ([target, ...edges].every(t => terrainSightClear(objects, position, t, focus?.id))) return { kind, label, feet, position, target, ...(focus && point === subjectPoint ? { subjectId: focus.id } : {}) };
    }
    return null;
  };

  // 先の道の曲がり角を、近い所から遠い所まで候補にする（主役が見えなければ、見える先の道を向く）。
  const waypoints = (from) => road.map((p, i) => i / (road.length - 1)).filter(f => f > from + .05).map(f => {
    const [x, z] = along(road, f), s = standAt(x, z); return s ? [s[0], s[1] + PLAYER_EYE_HEIGHT, s[2]] : null;
  }).reverse();
  const entryAt = Math.min(.06, 2.4 / Math.max(4, road.slice(1).reduce((n, p, i) => n + Math.hypot(p.x - road[i].x, p.z - road[i].z), 0)));
  const views = [
    make('entry', '入口', entryAt, [subjectPoint, ...waypoints(entryAt)]),
    make('rest', '休憩地点', .5, [subjectPoint, ...waypoints(.5)]),
  ];
  // 高台: 終点の手前から、来た道の始まりと景色を向く。
  const back = standAt(...along(road, 0));
  const vista = make('vista', '高台', .93, [back && [back[0], back[1] + PLAYER_EYE_HEIGHT, back[2]], ...road.slice(0, -1).map(p => standAt(p.x, p.z)).filter(Boolean).map(s => [s[0], s[1] + PLAYER_EYE_HEIGHT, s[2]])]);
  views.push(vista);
  return views.filter(Boolean);
}
