// Builds the scenes used to check the stair connection by hand and by AI: the same two floors named once through the editor's own operation
// (what a person's confirmed proposal does) and once through the JSON the AI returns (`connections`), each saved as a project file the editor
// opens. Prints whether the two ways gave the same parts and what each check said.
//   node tools/make_connection_scenes.mjs [outDir]
import fs from 'node:fs';
import path from 'node:path';
import { compileTerrainDesign } from '../src/core/terrainDesign.js';
import { assembleGeneration } from '../src/core/generationAssembly.js';
import { validateObjects } from '../src/core/rules.js';
import { planConnection, applyConnection } from '../src/core/connectionKinds.js';
import { applyGeneratedConnections, roadEndsOf } from '../src/core/generatedConnections.js';

const out = process.argv[2] || 'output/connection-scenes';
fs.mkdirSync(out, { recursive: true });
const box = (id, role, pos, size, extra = {}) => ({ id, name: extra.name || id, role, type: 'box', pos, size, rot: [0, 0, 0], variant: 1, ...extra });
const logs = { participantId: 'User_01', aiGenerateCount: 0, manualEditCount: 0, undoCount: 0, redoCount: 0, generationTimes: [], promptHistory: [] };
const rationale = text => ({ overall_intent: text, spatial_plan: text, key_decisions: [], tradeoffs: [], generation_assembly: { version: 1, changes: [] } });
const save = (name, objects, note) => {
  const project = { metadata: { game_mode: 'free', theme: '', generator: 'connection-scenes', design_rationale: rationale(note) }, objects, logs, aiReview: null };
  fs.writeFileSync(path.join(out, `${name}.project.json`), JSON.stringify(project));
};
const strip = list => list.filter(o => o.connection).map(({ id, pos, size, rot }) => ({ id, pos, size, rot }));

const scenes = {
  // a deck above the ground, a room's loft, a porch on a hill: three kinds of height difference, one operation
  deck: { objects: validateObjects([box('ground', 'ground', [0, -.5, 0], [40, 1, 40], { name: '地面', color: '#6b8f5a' }), box('deck', 'platform', [0, 3.25, -8], [8, .5, 6], { name: 'ポーチ（高さ3.5m）', color: '#b08968' }), box('spawn', 'spawn', [0, .5, 12], [1, 1, 1], { name: '開始位置' })]),
    spec: { kind: 'stairs', fromId: 'ground', toId: 'deck', shape: 'switchback' } },
  loft: { objects: validateObjects([box('grd1', 'ground', [0, -.1, 0], [12, .2, 12], { name: '床下の地面' }), box('flr1', 'platform', [0, 0.1, 0], [8, .1, 10], { name: '展示室の床', color: '#c9b79c' }), box('loft1', 'platform', [0, 2, -2.5], [8, .1, 5], { name: 'ロフトの床', color: '#b08968' }), box('spawn', 'spawn', [0, .5, 4], [1, 1, 1], { name: '開始位置' })]),
    spec: { kind: 'stairs', fromId: 'flr1', toId: 'loft1', shape: 'switchback' } },
};
const report = {};
for (const [name, scene] of Object.entries(scenes)) {
  save(`${name}-base`, scene.objects, `${name}: 階段をつなぐ前（手動の操作を試す元の場面）`);
  const manual = applyConnection(scene.objects, scene.spec, { normalize: validateObjects, allowFallback: false });
  const viaAi = applyGeneratedConnections(scene.objects, [{ kind: scene.spec.kind, from_id: scene.spec.fromId, to_id: scene.spec.toId, shape: scene.spec.shape, id: manual.plan.connectionId }], { normalize: validateObjects });
  const same = JSON.stringify(strip(manual.objects)) === JSON.stringify(strip(viaAi.objects));
  report[name] = { spec: scene.spec, manualApplied: manual.applied, aiStatus: viaAi.report[0].status, identicalParts: same, summary: manual.plan.summary, checks: manual.plan.checks.map(c => `${c.passed ? 'OK' : 'NG'} ${c.id}: ${c.detail}`) };
  save(`${name}-manual`, manual.objects, `${name}: 手動の「階段でつなぐ」と同じ処理`);
  save(`${name}-ai`, viaAi.objects, `${name}: AIのconnectionsと同じ処理`);
}
// a porch above a hillside, from the end of a road: the terrain is compiled and assembled the way a generated stage is
{
  const draft = {
    objects: [box('ground', 'ground', [0, -.5, 0], [64, 1, 64]), box('porch', 'platform', [0, 5.7, -18], [10, .4, 6], { name: '玄関前のポーチ', supportId: '__generated_terrain', surfaceY: 5.9 }), box('spawn', 'spawn', [0, .5, 24], [1, 1, 1], { name: '開始位置' })],
    terrainDesign: { enabled: true, baseHeight: 0, material: 'grass', hills: [], ridges: [{ radius: 14, points: [{ x: -32, z: -20, rise: 3.5 }, { x: 0, z: -20, rise: 3.5 }, { x: 32, z: -20, rise: 3.5 }] }],
      pads: [{ x: 0, z: -18, width: 30, depth: 16, height: 3.5 }], paths: [{ width: 3, points: [{ x: 0, z: 24, height: 0 }, { x: 0, z: 6, height: 0.2 }, { x: 0, z: 0, height: 0.4 }] }] },
  };
  const raw = compileTerrainDesign(structuredClone(draft)), objects = validateObjects(assembleGeneration(raw.objects, validateObjects(raw.objects), { requirements: [] }, {}).objects);
  const roadEnds = roadEndsOf(raw.terrainCompilation), spec = { kind: 'stairs', fromId: '__generated_terrain', toId: 'porch', shape: 'switchback', fromPoint: [0, 0] };
  const manual = applyConnection(objects, spec, { normalize: validateObjects, allowFallback: false, roadEnds });
  const viaAi = applyGeneratedConnections(objects, [{ kind: 'stairs', from_id: '__generated_terrain', to_id: 'porch', shape: 'switchback', from_point: [0, 0], id: manual.plan.connectionId }], { normalize: validateObjects, roadEnds });
  report.hill = { spec, manualApplied: manual.applied, aiStatus: viaAi.report[0].status, identicalParts: JSON.stringify(strip(manual.objects)) === JSON.stringify(strip(viaAi.objects)), summary: manual.plan.summary, checks: manual.plan.checks.map(c => `${c.passed ? 'OK' : 'NG'} ${c.id}: ${c.detail}`) };
  save('hill-manual', manual.objects, 'hill: 手動の「階段でつなぐ」と同じ処理');
  save('hill-ai', viaAi.objects, 'hill: AIのconnectionsと同じ処理');
}
fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
