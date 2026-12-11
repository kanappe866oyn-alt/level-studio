import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createSampleProject } from '../src/core/sampleProjects.js';
import { createProceduralTerrainLayout } from '../src/core/proceduralTerrainPlan.js';
import { TERRAIN_VERSION, TERRAIN_FAMILIES, validateTerrainRecipe } from '../src/core/terrainRecipe.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import { recheckSpatialStage } from '../src/core/spatialRecheck.js';
import ASSETS from '../src/assets.json' with { type: 'json' };

// Offline acceptance matrix: one reproducible completed project for every
// family/orientation, followed by the same import and recheck as the editor.
const args = process.argv.slice(2);
if (args.length > 1 || (args.length && !/^--version=\d+$/.test(args[0]))) throw new Error('--version=生成ルール番号 を指定してください。');
const version = args.length ? Number(args[0].split('=')[1]) : TERRAIN_VERSION;
validateTerrainRecipe({ seed: 0, version });
const root = `output/generation-families-v${version}`;
mkdirSync(root, { recursive: true });
const cases = new Map();
for (let seed = 0; seed < 4096; seed++) {
  const v = createProceduralTerrainLayout(seed, { version }).variation, key = `${v.family}-${v.rotation}`;
  if (!cases.has(key)) cases.set(key, seed);
  if (cases.size === TERRAIN_FAMILIES.length * 4) break;
}
assert.equal(cases.size, TERRAIN_FAMILIES.length * 4);
const results = [];
for (const [key, seed] of cases) {
  try {
    const { project } = createSampleProject({ id: 'spatial-varied', mode: 'free', theme: 'harbor', prompt: '構造ルールから生成' }, { seed, version });
    const imported = validateProjectImport(JSON.parse(JSON.stringify(project)), ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG);
    assert.deepEqual(imported.objects, project.objects);
    const d = project.metadata.design_rationale.spatial_design;
    const r = recheckSpatialStage(imported.objects, d);
    assert.ok(r.passed, r.issues.join('\n'));
    assert.equal(r.routes, d.plan.requirements.minimumRoutes);
    assert.ok(r.buildingApproaches.every(b => b.passed));
    assert.equal(r.terrainJoins.walking.passedDirections, d.plan.connections.length * 12);
    assert.ok(r.sightlines.every(s => s.passed));
    writeFileSync(`${root}/${key}.json`, JSON.stringify(project));
    const row = { key, seed, passed: true, objects: project.objects.length, levels: [...new Set(d.plan.areas.map(a => a.level * 4))].sort((a,b) => a-b),
      routes: r.routes, entrances: r.buildingApproaches.length, portalDirections: r.terrainJoins.walking.passedDirections,
      longestSight: r.measurements.longestSightlines[0], highCoverage: r.measurements.highCoverage,
      screens: d.long_sight_screens || null };
    results.push(row); console.log(`PASS ${key} seed=${seed} objects=${row.objects} portals=${row.portalDirections} sight=${row.longestSight?.maxVisibleDistance.toFixed(1)}`);
  } catch (error) {
    results.push({ key, seed, passed: false, error: error.message }); process.exitCode = 1;
    console.error(`FAIL ${key} seed=${seed}: ${error.message.slice(0,500)}`);
  }
  writeFileSync(`${root}/summary.json`, JSON.stringify({ version, generatedAt: new Date().toISOString(), providerRequests: 0,
    scope: '4構成×4方向の完成形、JSON読込、保存寸法、全接続口、建物入口、指定目線。景観と対戦バランスの合格を意味しない。', passed: results.every(r => r.passed), completed: results.length, expected: cases.size, results }, null, 2));
}
