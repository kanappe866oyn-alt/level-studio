// Builds the finished stage of a saved response (no API calls, no review) and writes it as an editor project, to look at it.
//   node tools/render_saved.mjs eval/responses/<model>/<id> [repair] <out.json>
// The result is not a review-checked generation: use it for looking, not for counting as passed.
import fs from 'node:fs';
import * as rep from '../src/core/terrainDraftRepair.js';
import { expandDesignFeatures, splitRoadsAtBridges, orientBridges, bridgeRoadsOverRivers } from '../src/core/designFeatures.js';
import { harmonizeHeights } from '../src/core/heightNetwork.js';
import { planStairLandings } from '../src/core/stairLandings.js';
import { compileTerrainDesign } from '../src/core/terrainDesign.js';
import { assembleGeneration, finishGenerationSurfaces } from '../src/core/generationAssembly.js';
import { dressGeneratedTerrain } from '../src/core/terrainDressing.js';
import { validateObjects } from '../src/core/rules.js';

const args = process.argv.slice(2), out = args.pop(), base = JSON.parse(fs.readFileSync(`${args[0]}.json`, 'utf8')), brief = base.brief;
let d = args[1] === 'repair' ? JSON.parse(fs.readFileSync(`${args[0]}.repair.json`, 'utf8')) : base.stage;
const steps = [x => rep.retainTerrainDomain(x, null, brief), rep.redirectMissingTerrainSupport, rep.redirectDeadTerrainSupports, rep.clearInvalidStairFloors, rep.keepCliffSizes, rep.convertBackdropLandforms, expandDesignFeatures, orientBridges, x => bridgeRoadsOverRivers(x, brief), splitRoadsAtBridges, rep.fitTerrainDesignToGround, rep.clampTerrainDesignRanges, rep.separateNearbyPads, x => planStairLandings(x, brief), x => rep.connectRoadEndsToPads(x, brief), x => harmonizeHeights(x, brief), x => rep.regradeRoadsNearPads(x, brief), rep.dropCrowdedRoadPoints, rep.lengthenSteepRoads, rep.dropPlatformsDuplicatingPads, x => rep.dropStairsDuplicatingRoads(x, brief), x => rep.easePadHeights(x, brief), rep.clearRoadsOfDecoration, rep.clampTerrainProfiles];
for (const f of steps) d = f(d).draft;
const raw = compileTerrainDesign(d), assembled = assembleGeneration(raw.objects, validateObjects(raw.objects), brief, {}), objects = validateObjects(assembled.objects);
const dressed = dressGeneratedTerrain({ objects, brief, compilation: raw.terrainCompilation, mode: 'free', normalize: validateObjects });
const finished = finishGenerationSurfaces(dressed.objects, brief);
fs.writeFileSync(out, JSON.stringify({ metadata: { game_mode: 'free', design_rationale: { ground_size: [64, 64], spatial_plan: '確認用', overall_intent: '確認用', key_decisions: [], tradeoffs: [], terrain_compilation: raw.terrainCompilation, generation_assembly: { version: 1, changes: assembled.changes } } }, objects: finished }));
console.log('written', out, finished.length, 'assembly issues', assembled.issues.length);
