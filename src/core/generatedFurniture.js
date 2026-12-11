import { isUpright, localXZ, surfaceTop } from './spatialGeometry.js';

// The semantic reviewer has accepted a single box called "bench". Inspect only
// authored, named box furniture; shipped/custom meshes and log/solid furniture
// are outside this construction check. Never substitute a prepared assembly.
export function inspectGeneratedFurniture(objects, request) {
  if (/丸太|一体成型|一体成形|箱を(?:そのまま|使って|重ねて|積んで)?(?:台|ベンチ)(?:に|として)/.test(request)) return { checks: [], issues: [] };
  const asksBench = /ベンチ/.test(request) && !/ベンチ[^。]{0,6}(?:不要|なし|置かない)/.test(request);
  const asksTable = /商品台/.test(request) && !/商品台[^。]{0,6}(?:不要|なし|置かない)/.test(request);
  const parts = objects.filter(o => ['prop', 'wall', 'platform'].includes(o.role) && o.type === 'box' && isUpright(o) && !o.customModelUrl && o.spatialAppearance?.moduleId === 'direct_generation');
  const tops = parts.filter(o => !/脚|足|leg|背|back/i.test(o.name || '') &&
    (asksBench && /ベンチ|座面|bench|seat/i.test(o.name || '') || asksTable && /商品台|天板|table.?top|stand.?top/i.test(o.name || '')));
  const checks = tops.map(top => {
    const axis = top.size[0] >= top.size[2] ? 0 : 1, half = [top.size[0] / 2, top.size[2] / 2];
    const bottom = top.pos[1] - top.size[1] / 2;
    const supports = parts.filter(p => {
      if (p === top || p.size[1] < .15 || Math.abs(p.pos[1] + p.size[1] / 2 - bottom) > .08) return false;
      const [x, z] = localXZ(top, p.pos[0], p.pos[2]);
      const delta = (p.rot?.[1] || 0) - (top.rot?.[1] || 0), c = Math.abs(Math.cos(delta)), s = Math.abs(Math.sin(delta));
      const radius = [(p.size[0] * c + p.size[2] * s) / 2, (p.size[0] * s + p.size[2] * c) / 2];
      if (Math.abs(x) + radius[0] > half[0] + .08 || Math.abs(z) + radius[1] > half[1] + .08 || radius[axis] > half[axis] * .45) return false;
      const foot = p.pos[1] - p.size[1] / 2;
      return objects.some(floor => ['ground', 'landform', 'platform', 'corridor'].includes(floor.role) && floor !== top && floor !== p &&
        Number.isFinite(surfaceTop(floor, p.pos[0], p.pos[2])) && Math.abs(foot - surfaceTop(floor, p.pos[0], p.pos[2])) <= .15);
    });
    const offsets = supports.map(p => localXZ(top, p.pos[0], p.pos[2])[axis]);
    const spread = offsets.length > 1 ? Math.max(...offsets) - Math.min(...offsets) : 0;
    return { id: top.id, passed: top.size[1] <= .25 && spread >= half[axis] * .7, supportIds: supports.map(p => p.id) };
  });
  return { checks, issues: checks.filter(c => !c.passed).map(c => `${c.id}: ベンチ・商品台を箱1個や浮いた座面だけで代用しています。厚さ0.1〜0.25mの座面・天板と、両端寄りに分かれた2本以上の脚を個別のprop(surface指定)として設計してください。脚の上端を板の下面へ8cm以内、下端を地面や舗装へ15cm以内で接続し、通りと扉前を塞がないようにしてください。名前と材質だけでは完成扱いにしません。`) };
}
