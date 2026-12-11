import { worldXZ, surfaceTop, WALKING } from './spatialGeometry.js';

// A flat street needs no generated terrain. Measure the actual thin paving box
// so a ground-level corridor is not mistaken for an absent path or an upper hall.
export function groundLevelStreetPaths(objects) {
  const ground = objects.find(o => o.role === 'ground');
  if (!ground || objects.some(o => o.id === '__generated_terrain')) return [];
  return objects.flatMap(o => {
    if (o.role !== 'corridor' || o.type !== 'box' || o.customModelUrl || !/street|road|path|通り|街路|散歩道|小道|路地/i.test(`${o.id} ${o.name || ''}`) ||
      Math.abs(o.rot?.[0] || 0) > .001 || Math.abs(o.rot?.[2] || 0) > .001 || o.size[1] > .3) return [];
    const alongX = o.size[0] > o.size[2], width = Math.min(o.size[0], o.size[2]), length = Math.max(o.size[0], o.size[2]);
    const height = o.pos[1] + o.size[1] / 2;
    if (width < 3 || width > 12 || length < 2 * width) return [];
    const points = [-1, 0, 1].map(sign => { const [x, z] = worldXZ(o, alongX ? sign * length / 2 : 0, alongX ? 0 : sign * length / 2); return { x, z, height }; });
    if (points.some(p => { const y = surfaceTop(ground, p.x, p.z); return !Number.isFinite(y) || height < y - .02 || height - y > WALKING.stepHeight || height - o.size[1] > y + .05; })) return [];
    return [{ id: o.id, width, points }];
  });
}

export function inspectGroundStreetPlacement(objects) {
  const ground = objects.find(o => o.role === 'ground');
  if (!ground || objects.some(o => o.id === '__generated_terrain')) return [];
  return objects.filter(o => o.role === 'corridor' && o.type === 'box' && !o.customModelUrl && /street|road|path|通り|街路|散歩道|小道|路地/i.test(`${o.id} ${o.name || ''}`) && o.size[1] <= .3).flatMap(o => {
    const y = surfaceTop(ground, o.pos[0], o.pos[2]);
    const top = o.pos[1] + o.size[1] / 2, bottom = top - o.size[1];
    if (!Number.isFinite(y) || Math.abs(top - y) > WALKING.stepHeight) return [];
    return top < y - .02 || bottom > y + .05 ? [`${o.id}: 地表の通りの上面=${top.toFixed(2)}m・下面=${bottom.toFixed(2)}mに対し、地面上面=${y.toFixed(2)}mです。舗装が埋まるか、下面に隙間があり縁で歩行が止まります。地面のsurfaceYを基準に、通りの下面を地面へ接続し、薄い舗装の上面と中心Yを計算し直してください。`] : [];
  });
}

// Compile an AI-authored thin ground street into terrain grading while retaining
// its paving object/ID. Elevated corridors and existing terrain paths stay intact.
export function compileGeneratedGroundPaths(draft, brief) {
  const design = draft?.terrainDesign;
  if (design?.enabled === false && Array.isArray(draft.objects)) {
    const changes = [];
    const objects = draft.objects.map(o => {
      if (o.role !== 'path' || o.type !== 'box' || o.customModelUrl || o.points || o.surface !== 'paving' ||
        !o.size?.every(Number.isFinite) || o.size[1] <= 0 || o.size[1] > .3 ||
        Math.min(o.size[0], o.size[2]) < 3 || Math.max(o.size[0], o.size[2]) < 2 * Math.min(o.size[0], o.size[2]) ||
        Math.abs(o.rot?.[0] || 0) > .001 || Math.abs(o.rot?.[2] || 0) > .001) return o;
      changes.push({ kind: 'flatStreetCompiled', id: o.id, reason: 'AIが箱で指定した舗装を、同じ寸法・位置・材質の歩けるcorridor床として構築' });
      return { ...o, role: 'corridor' };
    });
    return changes.length ? { draft: { ...draft, objects }, changes } : { draft, changes };
  }
  if (!design?.enabled || !Array.isArray(draft.objects) || design.paths?.length) return { draft, changes: [] };
  const ground = draft.objects.find(o => o.role === 'ground');
  const asksForRoad = brief?.requirements?.some(r => r.role === 'path');
  const paths = [], changes = [];
  const objects = draft.objects.map(object => {
    const street = object.role === 'path' || object.role === 'corridor' && asksForRoad && /street|road|path|通り|街路|散歩道|小道|路地/i.test(`${object.id} ${object.name || ''}`);
    if (!street || object.type !== 'box' || object.customModelUrl || !object.pos?.every(Number.isFinite) || !object.size?.every(Number.isFinite) ||
      Math.abs(object.rot?.[0] || 0) > .001 || Math.abs(object.rot?.[2] || 0) > .001 || object.size[1] <= 0 || object.size[1] > .3 ||
      object.supportId && ![ground?.id, '__generated_terrain'].includes(object.supportId)) return object;
    const height = object.surfaceY ?? object.pos[1] + object.size[1] / 2;
    if (!Number.isFinite(height) || ![design.baseHeight, ...(design.pads || []).map(p => p.height)].some(y => Math.abs(y - height) <= .2)) return object;
    const alongX = object.size[0] > object.size[2], width = object.size[alongX ? 2 : 0], length = object.size[alongX ? 0 : 2];
    if (width < 3 || width > 12 || length < width * 2) return object;
    const points = [-1, 1].map(sign => {
      const [x, z] = worldXZ(object, alongX ? sign * length / 2 : 0, alongX ? 0 : sign * length / 2);
      return { x, z, height };
    });
    paths.push({ width, points });
    changes.push({ kind: 'groundStreetCompiled', id: object.id, width, points,
      reason: 'AIが薄い箱で指定した地表の通りを、同じ中心線・幅・標高の地形の道へ変換。舗装とIDを保持' });
    return { ...object, role: 'corridor', surfaceY: height };
  });
  return changes.length ? { draft: { ...draft, objects, terrainDesign: { ...design, paths } }, changes } : { draft, changes };
}
