// Stair check on saved responses (no API calls): runs the generation repairs, the compile and the assembly,
// then walks every stair up and down with the real walker and reports floating/buried ends and blocked roads.
//   node tools/check_stairs.mjs eval/responses/gemini-3.5-flash-lite/image_cliff_x [repair]
import fs from 'node:fs';
import * as rep from '../src/core/terrainDraftRepair.js';
import { planStairLandings } from '../src/core/stairLandings.js';
import { compileTerrainDesign } from '../src/core/terrainDesign.js';
import { assembleGeneration } from '../src/core/generationAssembly.js';
import { validateObjects } from '../src/core/rules.js';
import { inspectGeneratedNavigation } from '../src/core/generatedStageInspection.js';
import { inspectTerrainRoutes } from '../src/core/terrainRouteInspection.js';
import { surfaceTop, createSpatialWorld, worldXZ } from '../src/core/spatialGeometry.js';
import { advanceWalker } from '../src/core/walkingPhysics.js';

const [base, which] = process.argv.slice(2);
const saved = JSON.parse(fs.readFileSync(`${base}.json`, 'utf8')), brief = saved.brief;
let draft = which === 'repair' ? JSON.parse(fs.readFileSync(`${base}.repair.json`, 'utf8')) : saved.stage;
const steps = [d => rep.retainTerrainDomain(d, null, brief), rep.redirectMissingTerrainSupport, rep.fitTerrainDesignToGround, rep.clampTerrainDesignRanges, rep.separateNearbyPads, d => planStairLandings(d, brief),
  d => rep.connectRoadEndsToPads(d, brief), d => rep.regradeRoadsNearPads(d, brief), rep.dropCrowdedRoadPoints, rep.lengthenSteepRoads, rep.dropPlatformsDuplicatingPads, d => rep.dropStairsDuplicatingRoads(d, brief), rep.clearRoadsOfDecoration, rep.clampTerrainProfiles];
for (const f of steps) draft = f(draft).draft;
const raw = compileTerrainDesign(draft), out = assembleGeneration(raw.objects, validateObjects(raw.objects), brief, {}), objects = validateObjects(out.objects);
const world = createSpatialWorld(objects), terrain = objects.find(o => o.id === '__generated_terrain');
const report = { assemblyIssues: out.issues, navigation: inspectGeneratedNavigation(objects).issues, roads: inspectTerrainRoutes(objects, raw.terrainCompilation).issues, stairs: [] };
for (const stair of objects.filter(o => o.role === 'climb')) {
  const L = stair.size[2], at = s => worldXZ(stair, 0, s * L / 2), srcStair = (draft.objects.find(o => o.id === stair.id)) || {};
  const to = objects.find(o => o.id === srcStair.stairTo), from = objects.find(o => o.id === srcStair.stairFrom);
  const bottom = stair.pos[1] - stair.size[1] / 2, topY = stair.pos[1] + stair.size[1] / 2;
  const [fx, fz] = at(-1.2), [ux, uz] = at(1.2);
  const lower = from ? surfaceTop(from, fx, fz) : null, upper = to ? surfaceTop(to, ux, uz) : null;
  const walk = (a, b, state) => { const [x0, z0] = at(a), [x1, z1] = at(b); for (let i = 0; i < 600; i++) state = advanceWalker(world, state, (x1 - x0) / 600, (z1 - z0) / 600, .016); return state; };
  const [sx, sz] = at(-1.6);
  let state = walk(-1.6, 1.8, { x: sx, z: sz, y: surfaceTop(terrain, sx, sz) ?? bottom, vy: 0 });
  const up = upper !== null && Math.abs(state.y - upper) < .3;
  state = walk(1.8, -1.6, state);
  const down = lower !== null && Math.abs(state.y - lower) < .3;
  report.stairs.push({ id: stair.id, from: srcStair.stairFrom, to: srcStair.stairTo, footGap: lower === null ? null : +(bottom - lower).toFixed(2), topGap: upper === null ? null : +(topY - upper).toFixed(2), climbsUp: up, comesDown: down });
}
console.log(JSON.stringify(report, null, 1));
