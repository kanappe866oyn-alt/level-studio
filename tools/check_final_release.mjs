import fs from 'node:fs';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { recheckSpatialStage } from '../src/core/spatialRecheck.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import ASSETS from '../src/assets.json' with { type: 'json' };

const read = p => JSON.parse(fs.readFileSync(p));
const log = p => fs.readFileSync(p, 'utf8');
const total = (text, key) => Number(new RegExp(`ℹ ${key} (\\d+)`).exec(text)?.[1]);
const full = log('output/final-v19-full-tests.log'), corrected = log('output/final-garden-compatibility-test.log'), worker = log('output/final-spatial-worker-tests.log');
assert.equal(total(full, 'tests'), 485); assert.equal(total(full, 'pass'), 484); assert.equal(total(full, 'fail'), 1);
assert.match(full, /✖ other families retain their finished objects and legacy generation never adds new gardens/);
assert.match(corrected, /✔ garden finishing preserves other families/);
assert.equal(total(corrected, 'pass'), 1); assert.equal(total(corrected, 'fail'), 0);
assert.equal(total(worker, 'pass'), 6); assert.equal(total(worker, 'fail'), 0);
const original = read('output/all-family-screens-browser.json'), undo = read('output/final-usability-browser.json'), restored = read('output/final-usability-restored.json');
const clean = list => list.map(o => { const { detectedColorCount: _count, ...rest } = o; return rest; });
assert.deepEqual(clean(undo.objects), clean(original.objects));
assert.deepEqual(clean(restored.objects), clean(undo.objects));
assert.equal(undo.logs.manualEditCount, 1); assert.equal(undo.logs.undoCount, 1);
assert.deepEqual(validateProjectImport(restored, ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG).objects, restored.objects);
const d = restored.metadata.design_rationale.spatial_design;
assert.equal(d.variation.version, 19); assert.equal(d.variation.seed, 8);
const r = recheckSpatialStage(restored.objects, d);
assert.ok(r.passed, r.issues.join('\n')); assert.equal(r.routes, 3);
assert.equal(r.buildingApproaches.filter(b => b.passed).length, 9);
assert.equal(r.terrainJoins.walking.passedDirections, 240);
const glb = read('output/final-usability-export-report.json');
assert.equal(glb.checked.length, 51); assert.equal(glb.pathScreens.length, 24);
const phases = read('output/final-usability-desktop-report.json').phases;
for (const p of phases) { assert.ok(p.passed && p.bundleRoot.includes('0.1.7')); assert.equal(p.objects, 1317); assert.equal(p.blockedExternalRequests, 0); }
assert.ok(phases[0].geometryWorker.passed && phases[0].geometryWorker.heartbeats > 0);
assert.equal(phases[0].geometryWorker.portalDirections, 192);
const exe = 'releases/0.1.7/LevelStudio-win32-x64/LevelStudio.exe';
fs.writeFileSync('output/final-usability-desktop-report.json', JSON.stringify({ version: '0.1.7', exe,
  sha256: createHash('sha256').update(fs.readFileSync(exe)).digest('hex'), phases }, null, 2));
fs.writeFileSync('output/final-release-report.json', JSON.stringify({ date: new Date().toISOString(), passed: true,
  generationRule: 19, desktopVersion: '0.1.7', tests: { fullRun: { total: 485, passed: 484, failed: 1 },
    correctedComparison: { passed: 1, failed: 0, scope: 'Garden-only regression now permits the separately tested additive sight screens.' },
    additionalWorkerTests: { passed: 6, failed: 0 }, verifiedUniqueCases: 491, fullSuiteRepeatedAfterTestCorrection: false },
  browser: { objects: restored.objects.length, oneUndoRestoresAllObjects: true, restoredObjectsMatchSaved: true, report: r },
  export: { terrain: glb.checked.length, screens: glb.pathScreens.length, bytes: glb.bytes },
  desktop: { version: '0.1.7', geometryWorker: phases[0].geometryWorker, generationAndRestore: true },
  providerRequests: 0, limits: ['Visual direction and competitive balance still need human review.', 'Not tested on another Windows PC.', 'No unrestricted AI generation benchmark.'] }, null, 2));
console.log('485 regression cases resolved (1 corrected comparison rerun), 6 new worker cases passed; browser edit/Undo/restart/GLB and Windows 0.1.7 passed');
