import { BUILDING_VARIANTS } from './buildingKit.js';
import { groundLevelStreetPaths } from './generatedGroundPaths.js';

// Only an unqualified request to face streets/plazas applies to every building.
// Cardinal-only directions and instructions for a subset remain separate goals.
export function inspectRequestedFrontages(objects, compilation, request) {
  const sentence = request.split(/[。！？\n]/).find(s => /(?:正面|玄関|入口)[^。]{0,24}(?:通り|街路|道路|道|広場)[^。]{0,12}(?:向け|向[くいかう])/.test(s)
    && !/一部|だけ|のみ|以外|除く|反対|向け(?:ない|ず|ません)|向か(?:ない|ず)|向いて(?:い)?ない|(?:倉庫|町家|店舗|住宅|ビル)[^、。]{0,6}(?:の|は)[^、。]{0,4}(?:正面|玄関|入口)/.test(s));
  if (!sentence) return { checked: 0, checks: [], issues: [] };
  const streets = /通り|街路|道路|道/.test(sentence), plazas = /広場/.test(sentence);
  const paths = streets ? compilation?.source?.paths?.length ? compilation.source.paths : groundLevelStreetPaths(objects) : [];
  const plazaObjects = plazas ? objects.filter(o => o.role === 'platform' && /広場|中庭|plaza|court/i.test(o.name || o.id)) : [];
  const checks = [];
  for (const building of objects.filter(o => o.role === 'building' && !o.customModelUrl && BUILDING_VARIANTS.includes(o.variant || 1))) {
    const [x, , z] = building.pos, yaw = building.rot?.[1] || 0, targets = [];
    for (const path of paths) for (let i = 1; i < path.points.length; i++) {
      const a = path.points[i - 1], b = path.points[i], dx = b.x - a.x, dz = b.z - a.z;
      const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1)));
      targets.push({ x: a.x + dx * t, z: a.z + dz * t, kind: '通り' });
    }
    for (const plaza of plazaObjects) targets.push({ x: plaza.pos[0], z: plaza.pos[2], kind: '広場' });
    const options = targets.map(target => {
      const dx = target.x - x, dz = target.z - z, distance = Math.hypot(dx, dz);
      return { ...target, distance, alignment: distance > .1 ? (Math.sin(yaw) * dx + Math.cos(yaw) * dz) / distance : 1, yaw: Math.atan2(dx, dz) };
    }).sort((a, b) => a.distance - b.distance);
    const facing = options.find(t => t.alignment >= .5);
    const desired = options[0];
    const check = { id: building.id, passed: !!facing, yaw, ...(facing || desired ? { target: facing || desired } : {}) };
    checks.push(check);
  }
  return { checked: checks.length, checks, issues: checks.filter(c => !c.passed).map(c =>
    `${c.id}: 指定された通り・広場に建物の正面が向いていません。正面はローカル+Zです。${c.target ? `現在の位置から${c.target.kind}(${c.target.x.toFixed(2)}, ${c.target.z.toFixed(2)})へ向くrot[1]の目安は${c.target.yaw.toFixed(4)}ラジアンです。` : '指定先の地表の通りをterrainDesign.paths、広場を名前付きplatformとして設計してください。'}建物の種類・個数・位置を保持して向きと敷地を整えてください。`) };
}
