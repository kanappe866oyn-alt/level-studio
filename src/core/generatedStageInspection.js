import { analyzeWalkability } from './walkability.js';
import { createSpatialWorld, isWalkable, surfaceTop, worldXZ, boxesOverlap, getCollisionParts, footprintContains, isUpright, WALKING } from './spatialGeometry.js';
import ASSETS from '../assets.json' with { type: 'json' };
import { seatBuildingsOnGround } from './buildingGroundFit.js';
import { CatmullRomCurve3, Vector3 } from 'three';
import { splinePathRadius, SPLINE_PATH_FLATNESS } from './splinePathGeometry.js';
import { FLOOR_FINISH_MODULE } from './generatedSurface.js';

export function inspectRequestedVisiblePaths(objects, request = '') {
  const requested = String(request).split(/[。！？\n]/).some(c => /(?:曲がる|曲がった|曲線|湾曲).{0,12}(?:散策路|小道|遊歩道|歩道)/.test(c) && !/(?:散策路|小道|遊歩道|歩道)(?:は|が|を)?(?:不要|なし|作らない|設けない)/.test(c));
  if (!requested) return [];
  const paths = objects.filter(o => ['path', 'corridor', 'bridge'].includes(o.role));
  const curved = paths.some(o => o.type === 'spline' && o.points?.length >= 3 && o.points.slice(1).some((b,i) => {
    const a=o.points[i],dx=b[0]-a[0],dz=b[2]-a[2],length=Math.hypot(dx,dz);
    return length>1e-6&&o.points.some(p=>Math.abs(dx*(p[2]-a[2])-dz*(p[0]-a[0]))>length*.01);
  }));
  const straight = paths.filter(o=>o.type!=='spline');
  const turning = straight.some(a=>straight.some(b=>Math.abs(Math.sin((a.rot?.[1]||0)-(b.rot?.[1]||0)+(a.size[0]>a.size[2]?Math.PI/2:0)-(b.size[0]>b.size[2]?Math.PI/2:0)))>.001));
  return curved||turning ? [] : ['曲がる散策路の指定がありますが、実際に曲がる道がありません。role=pathのpointsを一直線でない曲線として設計するか、向きの変わる歩道を接続してください。地面上の余白や直線の道を、説明だけで曲がる散策路の代用にしないでください。'];
}

// Check planted bases against the rendered ribbon, not the path's nominal box.
// Crowns may overhang a walk; a plant rooted in the walking band cannot.
export function requestedPathRootMask(objects, request = '') {
  if (!String(request).split(/[。！？\n]/).some(c => /(?:歩く帯|歩行帯|通路|散策路|小道|歩道|道).{0,24}(?:空け|塞がない|塞がず|残す|残して|確保)/.test(c) && !/空けない|空けなくて|残さない|確保しない/.test(c))) return ()=>[];
  const paths = objects.filter(o => o.role === 'path' && o.type === 'spline' && o.points?.length >= 2&&o.points.every(p=>Array.isArray(p)&&p.length===3&&p.every(Number.isFinite)));
  const tests=paths.map(path=>{
    const curve = new CatmullRomCurve3(path.points.map(p => new Vector3(...p)));
    const samples = curve.getSpacedPoints(64), radius = splinePathRadius(path.size?.[0]);
    return {id:path.id,contains:plant=>{
      const bottom = plant.pos[1] - plant.size[1] / 2;
      return samples.slice(1).some((b, i) => {
        const a = samples[i], dx = b.x - a.x, dz = b.z - a.z, length2 = dx * dx + dz * dz;
        const t = length2 ? Math.max(0, Math.min(1, ((plant.pos[0] - a.x) * dx + (plant.pos[2] - a.z) * dz) / length2)) : 0;
        const y = a.y + (b.y - a.y) * t + radius * SPLINE_PATH_FLATNESS;
        return Math.abs(bottom - y) < .3 && Math.hypot(plant.pos[0] - a.x - dx * t, plant.pos[2] - a.z - dz * t) < radius - .1;
      });
    }};
  });
  for(const path of objects.filter(o=>['path','corridor','bridge'].includes(o.role)&&o.type==='box'&&isUpright(o)&&!o.customModelUrl))tests.push({id:path.id,contains:plant=>{
    const y=surfaceTop(path,plant.pos[0],plant.pos[2]);
    return Number.isFinite(y)&&Math.abs(plant.pos[1]-plant.size[1]/2-y)<.3&&footprintContains(path,plant.pos[0],plant.pos[2],.1);
  }});
  return plant=>tests.filter(t=>t.contains(plant)).map(t=>t.id);
}

export function inspectRequestedClearPaths(objects,request=''){
  const mask=requestedPathRootMask(objects,request);
  return objects.filter(o=>['plant','tree'].includes(o.role)&&!o.attachment).flatMap(plant=>mask(plant).map(id=>`${plant.id}: 植物の根元（世界XZ=[${plant.pos[0].toFixed(3)},${plant.pos[2].toFixed(3)}]）が散策路 ${id} の実際の形状上にあります。歩く帯を空ける指定に従い、pointsと道幅を読み、植栽を道の外へ設計し直してください。道を消したり狭めたりして代用しないでください。`));
}

// Inspection markers are temporary: never add gameplay objects or change a user's
// requested counts just to make a scene testable.
export function inspectGeneratedNavigation(objects) {
  const world = createSpatialWorld(objects);
  const terrain = objects.find(o => o.id === '__generated_terrain' && o.terrainProfile?.surfaceGrid);
  const surfaces = objects.filter(o => isWalkable(o) && o.role !== 'climb' && !(o.role === 'ground' && terrain &&
    o.rot.every(v => v === 0) && terrain.rot.every(v => v === 0) && o.pos[0] === terrain.pos[0] && o.pos[2] === terrain.pos[2] &&
    o.size[0] <= terrain.size[0] && o.size[2] <= terrain.size[2] && o.pos[1] + o.size[1]/2 <= terrain.pos[1] - terrain.size[1]/2 + 1e-6));
  const markers = [];
  const issues = [];
  if (!surfaces.length) issues.push('歩行可能な床がありません。');
  for (const stair of objects.filter(o => o.role === 'climb' && o.variant !== 2)) {
    const blockers = new Set();
    for (const step of getCollisionParts(stair)) {
      const y = step.pos[1] + step.size[1] / 2;
      if (!world.blocked(step.pos[0], step.pos[2], y)) continue;
      for (const other of objects.filter(o => o.id !== stair.id)) {
        if (createSpatialWorld([other]).blocked(step.pos[0], step.pos[2], y)) blockers.add(other.id);
      }
    }
    if (blockers.size) issues.push(`${stair.id}: 階段途中の通行・頭上を ${[...blockers].join(', ')} が塞いでいます。これらを階段の外へ移すか開口を設け、頭上1.8m以上を確保してください。`);
    for (const end of [-1, 1]) {
      const y = stair.pos[1] + end * stair.size[1] / 2;
      for (const lateral of [-0.5, 0, 0.5]) {
        const [x, z] = worldXZ(stair, lateral * Math.max(0, stair.size[0] - 0.8), end * (stair.size[2] / 2 + 0.38));
        const support = surfaces.some(s => { const top = surfaceTop(s, x, z); return Number.isFinite(top) && Math.abs(top - y) <= 0.12; });
        if (!support || world.blocked(x, z, y) || world.dangerous(x, z, y)) {
          issues.push(`${stair.id}: 階段${end < 0 ? '下' : '上'}端の踊り場が未接続または閉塞しています。段端と床上面を12cm以内で接続し、通行幅を確保してください。`);
          break;
        }
      }
    }
  }
  const buildings = objects.filter(o => o.role === 'building').map(building => ({ building, collision: createSpatialWorld([building]) }));
  for (const surface of surfaces) {
    if (surface.size[0] < 1 || surface.size[2] < 1) continue;
    // A finish on the same floor is part of its tested surface, not another destination.
    if (surface.spatialAppearance?.moduleId === FLOOR_FINISH_MODULE) {
      const [x, , z] = surface.pos, top = surfaceTop(surface, x, z);
      if (surfaces.some(s => s !== surface && Math.abs((surfaceTop(s, x, z) ?? Infinity) - top) <= .02)) continue;
    }
    let point;
    const samples = [0, -0.25, 0.25, -0.42, 0.42];
    const checkedPoints = [];
    for (const [u, v] of samples.flatMap(u => samples.map(v => [u, v]))) {
      const [x, z] = worldXZ(surface, surface.size[0] * u, surface.size[2] * v);
      const y = surfaceTop(surface, x, z);
      if (Number.isFinite(y)) checkedPoints.push([x, y, z]);
      if (Number.isFinite(y) && !world.blocked(x, z, y) && !world.dangerous(x, z, y)) { point = [x, y + 0.05, z]; break; }
    }
    if (point) markers.push({ id: `__inspection_${surface.id}`, role: 'checkpoint', type: 'box', pos: point, size: [0.1, 0.1, 0.1], rot: [0, 0, 0] });
    else {
      issues.push(`${surface.id}: 歩ける床面を確認できません。床を覆う建物・水・頭上の障害物を確認してください。`);
      for (const { building, collision } of buildings) {
        if (checkedPoints.length && checkedPoints.every(([x, y, z]) => collision.blocked(x, z, y))) {
          issues.push(`${building.id}: 建物が床 ${surface.id} の歩行検査点をすべて塞いでいます。店内など内部を歩く要求なら外観モデルを床・壁・開口部で組み立て直し、屋外を歩く要求なら建物の外に通れる余白を設けてください。`);
        }
      }
    }
  }
  // A strip outside a solid facade may pass the floor check even when it is
  // impossible to approach the equipment placed deep inside the same model.
  if (buildings.length && markers.length) {
    const equipment = objects.filter(o => ['prop', 'vehicle'].includes(o.role) && !o.attachment && isUpright(o));
    for (const { building, collision } of buildings) {
      const buried = equipment.filter(o => {
        if (!boxesOverlap(building, o)) return false;
        const [x, , z] = o.pos;
        const bottom = o.pos[1] - o.size[1] / 2;
        const onFloor = surfaces.some(s => Math.abs((surfaceTop(s, x, z) ?? Infinity) - bottom) <= .12);
        if (!onFloor || !collision.blocked(x, z, bottom)) return false;
        const u = o.size[0] / 2 + WALKING.radius + .25, v = o.size[2] / 2 + WALKING.radius + .25;
        return [[-u, -v], [-u, v], [u, -v], [u, v]].every(([dx, dz]) => {
          const [ax, az] = worldXZ(o, dx, dz);
          return collision.blocked(ax, az, bottom);
        });
      });
      if (buried.length) issues.push(`${building.id}: 建物外観が床の上の設備（${buried.slice(0, 4).map(o => o.name || o.role).join('、')}）とその周囲を塞いでいます。内部を歩く領域は外観モデルを外し、壁と入口の開口で囲ってください。外観だけを求められた場合は設備を建物の外に置いてください。`);
    }
  }
  const starts = objects.filter(o => o.role === 'spawn');
  if (!starts.length && markers.length) markers[0] = { ...markers[0], role: 'spawn' };
  const augmented = [...objects, ...markers];
  const forward = analyzeWalkability(augmented);
  // Reverse the graph traversal too: a one-way drop is not a stair connection.
  const reverse = markers.length > 1 ? analyzeWalkability(augmented.map(o => o.id === markers.at(-1).id ? { ...o, role: 'spawn' } : o.role === 'spawn' ? { ...o, role: 'checkpoint' } : o)) : null;
  issues.push(...forward.issues, ...(reverse?.issues || []));
  if (!['checked', 'no-targets'].includes(forward.status) || reverse && !['checked', 'no-targets'].includes(reverse.status)) issues.push('主要床への往復歩行を検証できませんでした。検証範囲または接続を調整してください。');
  return { status: issues.length ? 'warning' : 'checked', surfaces: markers.length, issues: [...new Set(issues)], notes: forward.notes, gaps: [...(forward.gaps || []), ...(reverse?.gaps || [])] };
}

export function generatedPlacementIssues(objects, { allowFloating = false } = {}) {
  // Only unambiguous duplicate volumes: normal touching floors, foundations and
  // facade kits deliberately intersect and are not treated as collisions here.
  const solids = objects.filter(o => ['building', 'tree', 'rock', 'tower'].includes(o.role) && !o.buildingPlacement && !o.spatialAppearance);
  const issues = [];
  const supports = objects.filter(isWalkable);
  if (!allowFloating) for (const object of objects) {
    if (!ASSETS.SEMANTIC_PREFABS[object.role]?.groundSnap || object.modelGrounding || object.buildingPlacement || object.spatialAppearance) continue;
    const bottom = object.pos[1] - object.size[1] / 2;
    const heights = supports.filter(s => s.id !== object.id).map(s => surfaceTop(s, object.pos[0], object.pos[2])).filter(Number.isFinite);
    const gap = heights.length ? heights.map(y => bottom - y).sort((a, b) => Math.abs(a) - Math.abs(b))[0] : Infinity;
    
    if (object.role === 'building') {
      const unsupported = [-.5,0,.5].some(u => [-.5,0,.5].some(v => {
        const [x,z]=worldXZ(object,object.size[0]*u,object.size[2]*v);
        return !supports.some(s=>s.id!==object.id && Number.isFinite(surfaceTop(s,x,z)) && Math.abs(bottom-surfaceTop(s,x,z))<=.12);
      }));
      if (unsupported) {
        // The model cannot see how far out a fixed-size building stands. Name a spot on the floor that carries it (a metre or less is
        // seated automatically; here it is farther), or say the floor is too small.
        const seat = seatBuildingsOnGround(objects, { maxShift: 15 }).moves.find(m => m.id === object.id);
        const hint = seat ? `例えば中心を[${seat.after.map(n => +n.toFixed(2))}]へ動かす（今の位置から${seat.distance.toFixed(1)}m）と、床の内側に収まります。` : '床が建物の実寸より小さいか、段差があります。床を広げるか、建物を別の平場へ移してください。';
        issues.push(`${object.id}: 建物の底面全体を支持できません。実寸と向きに合った平場が必要です。${hint}`);
      }
    }
    const inset = ['rock', 'cliff'].includes(object.role) ? Math.min(1, object.size[1] * 0.3) : 0.12;
    if (gap > 0.12 || gap < -inset) issues.push(`${object.id}: 接地不良（下面と支持面の差=${Number.isFinite(gap) ? gap.toFixed(2) : '支持面なし'}m）。浮き・埋まりを修正してください。${object.role === 'light' && gap > 0.12 ? 'role=lightは床に立つ光源の目印で、天井から吊れません。天井や壁の照明は、候補にある照明のpropモデル（ランプ・行灯・燭台・ガス灯など）にしてください。' : ''}`);
  }
  for (let i = 0; i < solids.length; i++) for (let j = i + 1; j < solids.length; j++) {
    const a = solids[i], b = solids[j];
    if (a.role !== b.role || !boxesOverlap(a, b)) continue;
    if (a.pos.every((v, k) => Math.abs(v - b.pos[k]) < Math.min(a.size[k], b.size[k]) * 0.2)) issues.push(`${a.id}/${b.id}: 同種モデルがほぼ同じ位置で重複しています。間隔を確保してください。`);
  }
  return issues;
}
