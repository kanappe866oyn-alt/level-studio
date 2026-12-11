// (2026-11-21, docs chapter 45) Walks every section of the assembled courses with the test play's own collision and
// moving pieces (walkingPhysics.advanceWalker on createSpatialWorld, wrapped by dynamics.js as FPSController does, the
// same jump speed, gravity and walking speed, frame by frame), not the checker's graph. A small bot per section: it
// starts 2 m inside the plateau it leaves, walks the section's line to 2.5 m inside the next plateau, jumps when the
// floor ahead is a step up it cannot walk or a gap, stands still while a lift carries it up and waits at a gap until a
// floor comes. A section passes when some start time (0 to 8 s, every 0.5 s) gets the bot onto the next plateau without
// falling or touching a hazard. Each course is built unmirrored (variant.mirror false: the lines are the plan's own).
//   node tools/diorama_section_walk.mjs   SEEDS=3 (seeds per request besides ch.44's)   IDS=sa01,sa13   OUT=<dir>
import fs from 'node:fs';
import path from 'node:path';
import { SKELETON_PROMPTS } from './diorama_skeleton_prompts.mjs';
import { generateDiorama } from '../src/diorama/generate.js';
import { createSpatialWorld, WALKING } from '../src/core/spatialGeometry.js';
import { advanceWalker } from '../src/core/walkingPhysics.js';
import { createDioramaDynamics } from '../src/diorama/dynamics.js';

const JUMP = 9.2, DT = 1 / 60;
const before = JSON.parse(fs.readFileSync('output/skeleton-2026-11-18/before/local.json', 'utf8'));
const seedOf = Object.fromEntries(before.rows.map(r => [r.id, r.seed]));
const ids = process.env.IDS ? new Set(process.env.IDS.split(',')) : null;
const extra = Number(process.env.SEEDS ?? 3);

function walkOnce(world0, dyn, line, t0) {
  const [x0, z0] = line.p0, [x1, z1] = line.p1;
  const L = Math.hypot(x1 - x0, z1 - z0), ux = (x1 - x0) / L, uz = (z1 - z0) / L;
  const start = [x0 - ux * 2, z0 - uz * 2], end = [x1 + ux * 2.5, z1 + uz * 2.5];
  let s = { x: start[0], y: line.h0, z: start[1], vy: 0 };
  let lastFloor = line.h0, waited = 0, aside = 0, asideUntil = -1;
  const low = Math.min(line.h0, line.h1) - 2.5;
  for (let f = 0; f < 60 * 40; f++) {
    const t = t0 + f * DT;
    dyn?.update(t);
    const w = dyn ? dyn.wrap(world0) : world0;
    const ground = w.floor(s.x, s.z, s.y + 0.02, 0.05);
    const grounded = Number.isFinite(ground) && s.y - ground < 0.08 && s.vy <= 0.01;
    // along the line: progress and a pull back onto it
    const along = (s.x - start[0]) * ux + (s.z - start[1]) * uz, off = -(s.x - start[0]) * uz + (s.z - start[1]) * ux;
    if (along >= L + 4.3 && Math.abs(s.y - line.h1) < 0.6) return { ok: true, t: +(f * DT).toFixed(1) };
    let move = 1;
    if (grounded) {
      const rising = Number.isFinite(ground) && ground > lastFloor + 0.004;
      lastFloor = ground;
      const ahead = d => w.floor(s.x + ux * d, s.z + uz * d, s.y, 1.25); // the highest floor a jump reaches
      const a1 = ahead(0.7);
      const step = Number.isFinite(a1) ? a1 - s.y : -Infinity;
      // a hazard just ahead (a rolling barrel, a sweeping bar): jump it, as a player does
      // (the test play judges a hit at the feet: only what reaches the feet is jumped)
      const danger = [0.5, 0.9, 1.3].some(d => w.dangerous(s.x + ux * d, s.z + uz * d, s.y)) ||
        [...Array(8).keys()].some(q => [0.8, 1.3].some(r => w.dangerous(s.x + Math.cos(q * Math.PI / 4) * r, s.z + Math.sin(q * Math.PI / 4) * r, s.y)));
      // the floor under the feet is about to vanish (a blinking step): leave it now
      let vanishing = false;
      if (dyn) { dyn.update(t + 0.3); vanishing = !Number.isFinite(dyn.wrap(world0).floor(s.x, s.z, s.y + 0.02, 0.05)); dyn.update(t); }
      if (rising) move = 0; // ride the lift up
      else if (danger) s.vy = JUMP;
      else if (vanishing) s.vy = JUMP;
      else if (step > WALKING.stepHeight - 0.05 && step <= 1.25) s.vy = JUMP; // a step up to jump
      else if (w.blocked(s.x + ux * 0.6, s.z + uz * 0.6, s.y) && !world0.blocked(s.x + ux * 0.6, s.z + uz * 0.6, s.y)) s.vy = JUMP; // something moving in the way (a box on a belt)
      else if (step < -1.5 && !(ahead(0.4) > s.y - 1.5)) {
        // a gap (at its edge): jump when there is floor within reach beyond it, else wait for one to come
        // (a floor that will still be there when the jump lands and a moment after: looked at 0.4-1.1 s on, then back to now)
        const reach = ww => [1.4, 1.8, 2.2, 2.6].map(d => ww.floor(s.x + ux * d, s.z + uz * d, s.y, 1.25)).find(v => Number.isFinite(v) && v - s.y <= 1.15 && v - s.y > -3);
        let far = reach(w);
        if (far !== undefined && dyn) { for (const ahead2 of [0.4, 0.8, 1.1]) { dyn.update(t + ahead2); if (reach(dyn.wrap(world0)) === undefined) far = undefined; } dyn.update(t); }
        if (far !== undefined) s.vy = JUMP; else { move = 0; waited += DT; if (waited > 8) return { ok: false, why: 'stuck at a gap' }; }
      }
    }
    // in the air, coming down over a floor whose end is just ahead: let go of forward (as a player does)
    if (!grounded && s.vy < 0) {
      const below = w.floor(s.x, s.z, s.y, 0), on = w.floor(s.x + ux * 0.6, s.z + uz * 0.6, s.y, 0);
      if (Number.isFinite(below) && s.y - below < 1.6 && !(on >= below - 0.3)) move = 0;
    }
    // something standing still in the way with no floor on it (a post, not a ledge): go round it, 1.4 m to the side
    if (grounded && world0.blocked(s.x + ux * 1.0, s.z + uz * 1.0, s.y + 0.65) && !(world0.floor(s.x + ux * 1.2, s.z + uz * 1.2, s.y, 1.25) > s.y + 0.3)) { aside = 1.4; asideUntil = along + 3.0; }
    if (along > asideUntil) aside = 0;
    const pull = (aside - off) * 0.6;
    const sp = WALKING.speed * DT * move;
    const dx = (ux - uz * pull) * sp, dz = (uz + ux * pull) * sp;
    s = advanceWalker(w, s, dx, dz, DT);
    if (dyn) { const m = dyn.act(s, DT, t, w); if (!w.blocked(m.x, m.z, m.y)) s = { ...s, x: m.x, z: m.z }; s.vy = m.vy; }
    if (process.env.TRACE && f % 6 === 0) console.log('  t', f, 'along', along.toFixed(2), 'off', off.toFixed(2), 'y', s.y.toFixed(2), 'vy', s.vy.toFixed(1), grounded ? 'G' : '');
    if (s.y < low) return { ok: false, why: 'fell', at: +(along).toFixed(1) };
    if (w.dangerous(s.x, s.z, s.y)) return { ok: false, why: 'hazard', at: +(along).toFixed(1) };
  }
  return { ok: false, why: 'time' };
}

const rows = [];
const tally = {};
for (const p of SKELETON_PROMPTS.filter(q => q.intent === 'athletic' && (!ids || ids.has(q.id)))) {
  for (const seed of [seedOf[p.id], ...Array.from({ length: extra }, (_, i) => i + 1)]) {
    const r = generateDiorama({ text: p.text, mode: 'athletic', seed, layout: 'assembled', variant: { mirror: false } });
    const lines = r.plan.sectionLines || [];
    const world = createSpatialWorld(r.objects);
    const dyn = createDioramaDynamics(r.objects);
    for (const [i, line] of lines.entries()) {
      if (process.env.SECTION && Number(process.env.SECTION) !== i + 1) continue;
      let res = null;
      for (let t0 = 0; t0 <= 8 && !res?.ok; t0 += 0.5) { const q = walkOnce(world, dyn, line, t0); if (!res || q.ok) res = q; }
      tally[line.id] = tally[line.id] || { ok: 0, n: 0 };
      tally[line.id].n++; if (res.ok) tally[line.id].ok++;
      rows.push({ id: p.id, seed, i: i + 1, section: line.id, kind: line.kind, dh: +(line.h1 - line.h0).toFixed(1), ...res });
      if (!res.ok) console.log('×', p.id, seed, i + 1, line.id, `dh ${(line.h1 - line.h0).toFixed(1)}`, res.why, res.at ?? '');
    }
  }
}
const ok = rows.filter(r => r.ok).length;
console.log(`sections walked: ${ok}/${rows.length}`);
console.log(Object.entries(tally).map(([k, v]) => `${k} ${v.ok}/${v.n}`).join('  '));
if (process.env.OUT) { fs.mkdirSync(process.env.OUT, { recursive: true }); fs.writeFileSync(path.join(process.env.OUT, 'section-walk.json'), JSON.stringify({ ok, total: rows.length, tally, rows }, null, 1)); }
