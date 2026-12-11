// Prints what a captured stage (from the editor's autosave) holds: objects, density verdict, repairs, walking check, review.
//   node tools/summarize_draft.mjs <file> [--objects]
import { readFile } from 'node:fs/promises';
const file = process.argv[2];
const draft = JSON.parse(await readFile(file, 'utf8')).drafts?.[0] || JSON.parse(await readFile(file, 'utf8'));
const project = draft.project || draft, objects = project.objects || [], dr = project.metadata?.design_rationale || {};
const roles = {};
for (const o of objects) roles[o.role] = (roles[o.role] || 0) + 1;
const out = {
  request: dr.generation_request, objects: objects.length, roles,
  density: dr.generation_density, calls: dr.generation_calls, model: dr.generation_model?.used,
  repairs: (dr.generation_assembly?.changes || []).map(c => c.kind || c.id).filter(Boolean).reduce((t, k) => (t[k] = (t[k] || 0) + 1, t), {}),
  navigation: dr.generation_navigation ? { status: dr.generation_navigation.status, surfaces: dr.generation_navigation.surfaces, issues: dr.generation_navigation.issues } : null,
  review: dr.generation_review ? { passed: dr.generation_review.checks?.filter(c => c.passed).length, of: dr.generation_review.checks?.length, omissions: dr.generation_review.omissions } : null,
  unsupported: dr.reference_alignment?.unsupported, tradeoffs: dr.tradeoffs,
  composition: dr.generation_composition ? { occupancy: dr.generation_composition.occupancy, groups: dr.generation_composition.groups?.length } : null,
  ground: objects.find(o => o.role === 'ground')?.size,
};
console.log(JSON.stringify(out, null, 1));
if (process.argv.includes('--objects')) for (const o of objects) console.log(o.id.padEnd(28), o.role.padEnd(9), String(o.name || '').slice(0, 14).padEnd(14), JSON.stringify(o.pos.map(v => +v.toFixed(1))), JSON.stringify(o.size.map(v => +v.toFixed(1))));
