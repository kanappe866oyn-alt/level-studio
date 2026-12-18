// (2026-12-04, docs chapter 61: rooms on upper floors too: the bot must end at the room's height)
// (2026-12-01, docs chapter 60) Walk into every room of an indoor stage with the test play's own physics
// (walkingPhysics.advanceWalker on createSpatialWorld, the walking speed, frame by frame), not only the checker's graph:
// the bot follows the checker's path from the start to each room's middle (its 0.5 m nodes as waypoints) and must get
// within 1.2 m of it in time, without falling. For the stages whose walls, doors and furniture this chapter changed.
//   node tools/diorama_room_walk.mjs   OUT=output/variety-2026-12-01/walk.json
import fs from 'node:fs';
import { generateDiorama } from '../src/diorama/generate.js';
import { buildNavigation } from '../src/diorama/validate.js';
import { createSpatialWorld, WALKING } from '../src/core/spatialGeometry.js';
import { advanceWalker } from '../src/core/walkingPhysics.js';
import { resolvePlayStart } from '../src/core/playStart.js';

const CASES = JSON.parse(process.env.CASES || JSON.stringify([
  ['お屋敷の中を探検したい', 'free', 1168084347], ['学校の校舎の中を探検', 'free', 1781578657], ['お城の中を散策する', 'free', 101],
  ['お屋敷の中で撃ち合い', 'fps', 104], ['教室が12個ある学校の中でチーム戦', 'fps', 202], ['オフィスビルの中で近距離戦', 'fps', 303],
]));

// (2026-12-09, docs chapter 68) `downhill`: a leg that goes down on purpose (a flow's stair-bridge back to the start)
// counts a fall only below the path itself, not 2 m under where the leg began
export function walkRooms(result, { downhill = false } = {}) {
  const world = createSpatialWorld(result.objects, { swimming: false });
  const nav = buildNavigation(result.objects);
  const start = resolvePlayStart(result.objects, world, result.report.playStart);
  const from = nav.nodeAt(start[0], start[2], start[1], 0.6) >= 0 ? nav.nodeAt(start[0], start[2], start[1], 0.6) : nav.nearest(start[0], start[2], start[1]);
  const s0 = nav.search(from);
  const rows = [];
  for (const d of result.plan.districts || []) {
    const to = nav.nodeAt(d.p[0], d.p[2], d.p[1] ?? 0, 1.2) >= 0 ? nav.nodeAt(d.p[0], d.p[2], d.p[1] ?? 0, 1.2) : nav.nearest(d.p[0], d.p[2], d.p[1] ?? 0);
    if (to < 0 || !s0.reached(to)) { rows.push({ room: d.name, ok: false, why: 'no path' }); continue; }
    const way = nav.pathTo(s0.prev, to);
    let s = { x: start[0], y: start[1], z: start[2], vy: 0 };
    const dt = 1 / 60;
    let k = 0, t = 0, fell = false;
    const limit = 6 + way.length * 0.5 / WALKING.speed * 2.5;
    // (2026-12-04, docs chapter 61) stopped by a post right on the line (a flag pole by the drive): as a player would,
    // step sideways for a moment
    // (2026-12-08, docs chapter 65) to the left, then to the right the next time, as a player tries both ways round
    let lastX = s.x, lastZ = s.z, still = 0, side = 0, turns = 0;
    let low = start[1];
    while (t < limit && k < way.length) {
      const w = way[k];
      const dx = w.x - s.x, dz = w.z - s.z, n = Math.hypot(dx, dz);
      // Follow the half-metre grid closely at corners. Skipping a waypoint
      // 0.35 m early could cut across a crate despite a clear route around it.
      if (n < 0.15) { k++; continue; }
      let mx = dx / n, mz = dz / n;
      if (side > 0) { const sg = turns % 2 ? -1 : 1; mx = -dz / n * sg; mz = dx / n * sg; side--; }
      s = advanceWalker(world, s, mx * WALKING.speed * dt, mz * WALKING.speed * dt, dt);
      if (Math.hypot(s.x - lastX, s.z - lastZ) < 0.002) { if (++still > 20 && !side) { side = 18; still = 0; turns++; } } else still = 0;
      lastX = s.x; lastZ = s.z;
      // (2026-12-04, docs chapter 61) a fall: 1.5 m or more under the path's next node (an upper floor, a stair)
      // (2026-12-09, docs chapter 69) a leg down the stairs to a cellar or into a cave goes below the start on purpose: the
      // fall is counted under the path's lowest node so far, not under the start
      low = Math.min(low, w.h);
      if ((!downhill && s.y < Math.min(start[1], low) - 2) || s.y < w.h - 1.5) { fell = true; break; }
      t += dt;
    }
    const end = way[way.length - 1];
    const left = Math.hypot(end.x - s.x, end.z - s.z) + (Math.abs(end.h - s.y) > 0.5 ? 9 : 0);
    rows.push({ room: d.name, ok: !fell && left < 1.2, seconds: +t.toFixed(1), left: +left.toFixed(2), ...(fell ? { fell } : {}), ...(!fell && left >= 1.2 ? { next: way[k] || null, progress: [k,way.length] } : {}), end: [+s.x.toFixed(2), +s.y.toFixed(2), +s.z.toFixed(2)] });
  }
  return rows;
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop())) {
  const out = [];
  for (const [text, mode, seed] of CASES) {
    const r = generateDiorama({ text, mode, seed });
    const rows = walkRooms(r);
    out.push({ text, mode, seed, layout: r.report.layout, rooms: rows.length, walked: rows.filter(x => x.ok).length, missed: rows.filter(x => !x.ok) });
    console.log(`${text} (${mode}, ${r.report.layout}) ${rows.filter(x => x.ok).length}/${rows.length}`, rows.filter(x => !x.ok).map(x => `${x.room}:${x.why || x.left + 'm'}`).join(' '));
  }
  if (process.env.OUT) fs.writeFileSync(process.env.OUT, JSON.stringify(out, null, 1));
}
