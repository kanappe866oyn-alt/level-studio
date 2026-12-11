// Walks a saved stage with the same walker the test play uses (walkingPhysics + the spatial world), no window needed:
//   - every stair (role climb): from just below its bottom end, along its axis, to just past its top end;
//   - every generated road (terrain compilation paths): from the first point to the last, and back.
// The stage is not changed. Prints, per route, where the walk ended and the height it gained.
//   node tools/walk_stage.mjs <project.json>
import { readFile } from 'node:fs/promises';
import { createSpatialWorld, surfaceTop, worldXZ } from '../src/core/spatialGeometry.js';
import { advanceWalker } from '../src/core/walkingPhysics.js';

const file = process.argv[2];
const raw = JSON.parse(await readFile(file, 'utf8'));
const project = raw.drafts?.[0]?.project || raw.project || raw;
const objects = project.objects, world = createSpatialWorld(objects);
const terrain = objects.find(o => o.id === '__generated_terrain');
const floorAt = (x, z, y = 0, rise = 3) => { const h = world.floor(x, z, y, rise); return Number.isFinite(h) ? h : null; };
function walk(points, label, start) {
  let y = start ?? floorAt(points[0].x, points[0].z, 100) ?? 0;
  let state = { x: points[0].x, z: points[0].z, y, vy: 0 }, farthest = 0, minY = y, maxY = y;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i], count = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.08));
    for (let n = 0; n < count; n++) {
      state = advanceWalker(world, state, (b.x - a.x) / count, (b.z - a.z) / count, 0.016);
      minY = Math.min(minY, state.y); maxY = Math.max(maxY, state.y);
    }
    farthest = Math.hypot(state.x - b.x, state.z - b.z);
  }
  const end = points.at(-1);
  return { route: label, startY: +(start ?? y).toFixed(2), endY: +state.y.toFixed(2), gained: +(state.y - (start ?? y)).toFixed(2), maxY: +maxY.toFixed(2), reachedEnd: Math.hypot(state.x - end.x, state.z - end.z) < 0.4, offByM: +Math.hypot(state.x - end.x, state.z - end.z).toFixed(2) };
}
const rows = [];
for (const stair of objects.filter(o => o.role === 'climb' && o.variant !== 2)) {
  const bottom = stair.pos[1] - stair.size[1] / 2, top = stair.pos[1] + stair.size[1] / 2;
  const [x0, z0] = worldXZ(stair, 0, -stair.size[2] / 2 - 1.2), [x1, z1] = worldXZ(stair, 0, stair.size[2] / 2 + 1.2);
  const row = walk([{ x: x0, z: z0 }, { x: x1, z: z1 }], `stair ${stair.id} (rise ${stair.size[1].toFixed(2)} m)`, floorAt(x0, z0, bottom + 0.3) ?? bottom);
  row.expectedRise = +stair.size[1].toFixed(2); row.topSurfaceY = +top.toFixed(2); rows.push(row);
}
const paths = project.metadata?.design_rationale?.terrain_compilation?.source?.paths || [];
paths.forEach((p, i) => {
  const pts = p.points.map(q => ({ x: q.x, z: q.z }));
  rows.push(walk(pts, `road ${i + 1} forward (width ${p.width} m)`), walk([...pts].reverse(), `road ${i + 1} back`));
});
console.log(JSON.stringify({ file, objects: objects.length, terrain: !!terrain, walked: rows.length, rows }, null, 1));
