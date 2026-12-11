// No network: feeds a recorded AI response through the free-mode pipeline, then walks the main route with the real walking physics.
//   node tools/replay_walk_check.mjs <response.json | saved-draft.json> [--raw-path] [--redress]
import fs from 'node:fs';
import { generateFaithfulStage } from '../src/core/generationFidelity.js';
import { createPairedStageDesigner } from '../src/core/pairedStageDesign.js';
import { validateObjects } from '../src/core/rules.js';
import { inspectDraft } from '../src/core/generationQuality.js';
import { TERRAIN_DESIGN_PROMPT } from '../src/core/terrainDesign.js';
import { createSpatialWorld, getBounds } from '../src/core/spatialGeometry.js';
import { dressGeneratedTerrain } from '../src/core/terrainDressing.js';
import { advanceWalker } from '../src/core/walkingPhysics.js';

const saved = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
let objs;
if (saved.project?.objects) {
  // A saved draft: check it as stored. With --raw-path, path strips are re-normalised from their position and size as the AI wrote them.
  objs = saved.project.objects;
  if (process.argv.includes('--raw-path')) objs = validateObjects(objs.map(o => o.role === 'path' && o.type === 'spline' ? { ...o, type: 'box', points: undefined } : o));
  if (process.argv.includes('--redress')) {
    const compilation = { source: saved.project.metadata.design_rationale.terrain_compilation.source };
    objs = dressGeneratedTerrain({ objects: objs.filter(o => !o.id.startsWith('dress_')), brief: { requirements: [] }, compilation, mode: 'free', normalize: validateObjects }).objects;
  }
} else {
  const paired = createPairedStageDesigner({ basePrompt: TERRAIN_DESIGN_PROMPT, requestDesign: async () => saved, requestRepair: async p => { throw new Error('repair requested: ' + p.slice(-1500)); } });
  const request = '幅56m、奥行56m。北側に高い岩山(岩壁)を並べ、中央を東西に川が流れ、橋を1本かける。南側は平らな広場にし、広場から橋まで歩ける道を通す。建物は不要。';
  const result = await generateFaithfulStage({ request, theme: '', mode: 'free', hasImage: false, signal: AbortSignal.timeout(60000), basePrompt: TERRAIN_DESIGN_PROMPT, normalize: validateObjects,
    validateStage: (o, raw) => inspectDraft(o, 'free', { includeCollisions: false, includeNavigation: !raw }), requestBrief: paired.requestBrief, requestDraft: paired.requestDraft, requestReview: async () => ({ checks: [], omissions: [] }) });
  objs = result.objects;
}
const roles = {}; for (const o of objs) roles[o.role] = (roles[o.role] || 0) + 1;
console.log('objects', objs.length, JSON.stringify(roles));
console.log('path objects', objs.filter(o => o.role === 'path').map(o => `${o.id}:${o.type}${o.points ? ' points=' + JSON.stringify(o.points) : ''}`).join(' | '));
const water = objs.filter(o => o.role === 'water').map(getBounds);
const inWater = objs.filter(o => ['tree', 'plant', 'rock', 'cliff'].includes(o.role)).filter(o => { const b = getBounds(o); return water.some(w => b.maxX > w.minX && b.minX < w.maxX && b.maxZ > w.minZ && b.minZ < w.maxZ); });
console.log('water-overlapping nature/cliff objects', inWater.length, inWater.map(o => `${o.id}(${o.pos.map(v => v.toFixed(1))})`).join(' '));

const world = createSpatialWorld(objs);
function walk(from, to, label) {
  let [x, z] = from, y = world.floor(x, z, 5) ?? 0, vy = 0, minY = y, maxY = y;
  for (let i = 0; i < 4000; i++) {
    const dx = to[0] - x, dz = to[1] - z, d = Math.hypot(dx, dz);
    if (d < 0.5) return { label, ok: true, steps: i, end: [x, y, z].map(v => +v.toFixed(2)), minY: +minY.toFixed(2), maxY: +maxY.toFixed(2) };
    const step = Math.min(d, 4.5 / 30), s = advanceWalker(world, { x, y, z, vy }, dx / d * step, dz / d * step, 1 / 30);
    x = s.x; y = s.y; z = s.z; vy = s.vy; minY = Math.min(minY, y); maxY = Math.max(maxY, y);
    if (y < -3 || world.dangerous(x, z, y)) return { label, ok: false, reason: 'fell or entered water', at: [x, y, z].map(v => +v.toFixed(2)) };
  }
  return { label, ok: false, reason: 'did not arrive', at: [x, y, z].map(v => +v.toFixed(2)) };
}
console.log(JSON.stringify(walk([0, 20], [0, -9], 'plaza -> north bank')));
console.log(JSON.stringify(walk([0, -9], [0, 20], 'north bank -> plaza')));
