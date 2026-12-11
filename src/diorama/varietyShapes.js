// Additional structural recipes. The input is a name; all coordinates belong
// to this code. They share the existing terrain/bridge/stair builders.
export const VARIETY_SHAPES = {
  S: { name: 'S字の折り返し', words: ['S字', 'Ｓ字', 's-shaped'], path: [[0,0],[1,0],[2,0],[2,1],[1,1],[0,1],[0,2],[1,2],[2,2]], fps: { core: 'auto', K: 3, R: 4, D: 56, axis: 6, heights: [2.4,0,1.2] } },
  comb: { name: 'くし形の通り', words: ['くし形', '櫛形', 'くし状'], path: [[0,1],[0,0],[1,0],[1,1],[2,1],[2,0],[3,0],[3,1],[4,1]], free: [[0,1],[1,1],[2,1],[3,1],[4,1],[0,0],[2,0],[4,0]], tree: true, fps: { core: 'auto', K: 3, R: 3, D: 48, axis: 5, heights: [0,0,2.4], cross: 'all' } },
  doubleRing: { name: '二つの輪をつなぐ', words: ['二つの輪', '2つの輪', '二重の輪', '二連の広場'], path: [[0,1],[0,0],[1,0],[1,1],[2,1],[3,1],[3,0],[4,0],[4,1]], links: [[3,0],[8,5]], fps: { core: 'ring', K: 2, R: 3, D: 52, axis: 10, heights: [1.2,0,1.2] } },
  fan: { name: '扇形に広がる', words: ['扇形', '放射状の公園', '扇のよう'], path: [[0,2],[0,1],[0,0],[1,0],[2,0],[3,0],[4,0],[4,1],[4,2]], free: [[2,2],[2,1],[2,0],[1,1],[0,1],[3,1],[4,1],[1,0],[3,0]], tree: true, fps: { core: 'center', K: 1, R: 3, D: 52, axis: 10, heights: [2.4,0,2.4] } },
  branches: { name: '枝分かれした小道', words: ['枝道', '枝分かれ', '枝分かれした'], path: [[0,2],[0,1],[1,1],[1,0],[2,0],[2,1],[3,1],[3,2],[4,2]], free: [[2,3],[2,2],[2,1],[1,1],[0,1],[0,0],[3,1],[4,1],[4,0]], tree: true, fps: { core: 'auto', K: 3, R: 4, D: 52, axis: 7, heights: [1.2,0,3.6], cross: 'ends' } },
  staircase: { name: '階段状にずれる', words: ['階段状', '段違いの通り', '段違いの街'], path: [[0,3],[1,3],[1,2],[2,2],[2,1],[3,1],[3,0],[4,0]], climb: true, fps: { core: 'auto', K: 2, R: 3, D: 48, axis: 6, heights: [3.6,0,1.2], cross: 'all' } },
  ribbon: { name: '帯のように曲がる', words: ['帯状', '帯のよう', '長く曲がる', 'リボン状'], path: [[0,0],[1,0],[2,0],[2,1],[3,1],[4,1],[4,2],[5,2]], fps: { core: 'line', K: 3, R: 3, D: 38, axis: 5, heights: [1.2,0,0] } },
  arcade: { name: '並行する回廊', words: ['並行する回廊', '平行な回廊', 'はしご形', '格子の回廊'], path: [[0,0],[1,0],[2,0],[3,0],[3,1],[2,1],[1,1],[0,1]], links: [[0,7],[1,6],[2,5]], fps: { core: 'enclose', K: 2, R: 3, D: 52, axis: 12, heights: [0,0,1.2], cross: 'all' } },
};
export function varietyLattice(shape, mode, rng, count) {
  const def = VARIETY_SHAPES[shape];
  if (!def) return null;
  let seq = (mode !== 'athletic' && def.free || def.path).map(p => [...p]);
  if (count >= 2 && count < seq.length) seq = seq.slice(0, count);
  let links = seq.slice(1).map((_, i) => [i, i + 1]);
  if (mode !== 'athletic') {
    if (def.tree) {
      // A spanning tree over adjacent slots, rooted at a seeded junction.
      const root = rng.int(0, seq.length - 1), seen = new Set([root]), queue = [root]; links = [];
      for (let q = 0; q < queue.length; q++) for (const j of rng.shuffle(seq.map((_, i) => i))) {
        if (seen.has(j) || Math.abs(seq[queue[q]][0] - seq[j][0]) + Math.abs(seq[queue[q]][1] - seq[j][1]) !== 1) continue;
        seen.add(j); queue.push(j); links.push([queue[q], j]);
      }
    } else for (const [a, b] of def.links || []) if (a < seq.length && b < seq.length) links.push([a, b]);
  }
  const C = Math.max(...seq.map(p => p[0])) + 1, R = Math.max(...seq.map(p => p[1])) + 1;
  if (rng.chance(.5)) seq = seq.map(([x, z]) => [C - 1 - x, z]);
  return { C, R, seq, links, ...(def.climb ? { climb: true } : {}) };
}
