import { createSpatialWorld, worldXZ, isUpright, isWalkable, surfaceTop } from './spatialGeometry.js';
import { isGeneratedPrimitive } from './generatedSurface.js';

export function inspectGeneratedPassages(objects, request) {
  if (!/通れる|通過|通り抜け|往復|くぐ|歩|通行/.test(request)) return [];
  const gates = objects.filter(o => isGeneratedPrimitive(o) && o.type === 'extrusion' && /門|アーチ|入口|ゲート|gate|arch/i.test(o.name || ''));
  if (!gates.length) return [];
  const world = createSpatialWorld(objects), floors = objects.filter(isWalkable), issues = [];
  for (const gate of gates) {
    let clear = false;
    if (isUpright(gate)) for (let offset = -gate.size[0] / 2 + .5; offset <= gate.size[0] / 2 - .5; offset += .2) {
      let previousY;
      const count = Math.min(256, Math.ceil((gate.size[2] + .8) / .2));
      const route = Array.from({ length: count + 1 }, (_, i) => worldXZ(gate, offset, -gate.size[2] / 2 - .4 + (gate.size[2] + .8) * i / count));
      if (route.every(([x, z]) => {
        const candidates = floors.map(f => surfaceTop(f, x, z)).filter(Number.isFinite).sort((a, b) => a - b);
        const y = candidates.find(h => (previousY === undefined || Math.abs(h - previousY) <= .6) && !world.blocked(x, z, h) && !world.dangerous(x, z, h));
        if (y === undefined) return false;
        previousY = y; return true;
      })) { clear = true; break; }
    }
    if (!clear) issues.push(`${gate.id}: 門・アーチの輪郭内を地面から頭上1.8mまで通り抜けられません。底へ開く戸口はoutlineの下端Y=-0.5から上へ切り欠いてください。上からの切り欠きや、底へ触れるholesは通れる門になりません。幅1.5m以上の開口と、その前後に実際の歩行床を確保してください。`);
  }
  return issues;
}

// Inspect the requested boundary entrance in an authored indoor floor. A
// reviewer can call two touching wall halves an opening; collision geometry
// must leave a continuous walking-width strip at that edge.
export function inspectRequestedOpenings(objects, request) {
  const passageIssues = inspectGeneratedPassages(objects, request);
  if (!/室内|屋内|制御室|外壁/.test(request) || !/入口|開口/.test(request)) return passageIssues;
  const floor = objects.find(o => o.role === 'ground');
  if (!floor || objects.some(o => o.id === '__generated_terrain')) return passageIssues;
  const walls = objects.filter(o => o.role === 'wall' && o.size[1] >= 1.8);
  if (!walls.length) return passageIssues;
  const all = /四方[^。]{0,12}(?:外壁|壁)[^。]{0,16}(?:入口|開口)/.test(request);
  const sides = all ? ['北', '南', '東', '西'] : [...request.matchAll(/([北南東西])(?:側)?(?:の|に)?入口/g)].map(m => m[1]);
  const world = createSpatialWorld(objects), issues = [...passageIssues], y = floor.pos[1] + floor.size[1] / 2;
  for (const side of new Set(sides)) {
    const vertical = side === '北' || side === '南', half = floor.size[vertical ? 0 : 2] / 2, boundary = floor.size[vertical ? 2 : 0] / 2;
    const sign = side === '南' || side === '東' ? 1 : -1;
    let run = 0, max = 0;
    for (let offset = -half + .5; offset <= half - .5; offset += .25) {
      const clear = [.35, .75, 1.25].every(inset => {
        const across = sign * (boundary - inset), [x, z] = worldXZ(floor, vertical ? offset : across, vertical ? across : offset);
        return !world.blocked(x, z, y) && !world.dangerous(x, z, y);
      });
      run = clear ? run + .25 : 0; max = Math.max(max, run);
    }
    if (max < .75) issues.push(`${side}側の入口: 外壁の境界に歩ける開口がありません。壁の名前や分割だけでは開口になりません。地面の${side}端から内側1.25mまで、幅1.5m以上・頭上1.8m以上の連続した隙間を実際の壁寸法と座標で残し、室内の通路につなげてください。`);
  }
  return issues;
}
