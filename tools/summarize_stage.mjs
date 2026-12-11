// Plain facts about finished stages (no looks): objects, floor, walls, doorway, completeness, reachable equipment, tall landmarks.
//   node tools/summarize_stage.mjs <name=path.json> ...   (path may be a saved project or a captured autosave)
import { readFileSync } from 'node:fs';
import zlib from 'node:zlib';
import { validateObjects } from '../src/core/rules.js';
import { shellFloor, closedSides } from '../src/core/stageShell.js';
import { inspectFeatureAccess } from '../src/core/featureAccess.js';
import { inspectGenerationCompleteness } from '../src/core/generationCompleteness.js';
import { inspectGeneratedNavigation } from '../src/core/generatedStageInspection.js';

const rows = [];
for (const arg of process.argv.slice(2)) {
  const [name, file] = arg.includes('=') ? arg.split('=') : [arg, arg];
  let raw = JSON.parse(readFileSync(file, 'utf8'));
  if (raw.encoding === 'gzip-base64') raw = JSON.parse(zlib.gunzipSync(Buffer.from(raw.data, 'base64')).toString('utf8'));
  const project = raw.drafts?.[0]?.project || raw, rationale = project.metadata?.design_rationale || {};
  const objects = validateObjects(project.objects), floor = shellFloor(objects) || objects.find(o => o.role === 'ground');
  const walls = objects.filter(o => o.role === 'wall');
  const span = floor ? { minX: floor.pos[0] - floor.size[0] / 2, maxX: floor.pos[0] + floor.size[0] / 2, minZ: floor.pos[2] - floor.size[2] / 2, maxZ: floor.pos[2] + floor.size[2] / 2, top: floor.pos[1] + floor.size[1] / 2 } : null;
  const access = inspectFeatureAccess(objects), nav = inspectGeneratedNavigation(objects);
  const complete = inspectGenerationCompleteness(objects, rationale.generation_request || '', { terrain: objects.some(o => o.id === '__generated_terrain') });
  rows.push({ name, objects: objects.length, floorM2: floor ? Math.round(floor.size[0] * floor.size[2]) : null, walls: walls.length, closedSides: span && walls.length ? closedSides(walls, span) : 0,
    doorway: walls.some(w => /入口/.test(w.name || '')) || objects.some(o => o.role === 'door'), shell: rationale.generation_space?.status || null,
    missing: complete.missing, carryNarrow: complete.carryNarrow || [], moved: (rationale.generation_assembly?.changes || []).filter(c => ['clearedWalkingZone', 'faceOpenSide', 'viewingStrip', 'roadGatePosts', 'specializedModelPreferred'].includes(c.kind)).map(c => c.kind), equipment: `${access.reachable?.length ?? 0}/${(access.reachable?.length ?? 0) + (access.unreachable?.length ?? 0)}`, accessStatus: access.status, navIssues: nav.issues.length,
    tall: objects.filter(o => o.size[1] >= 9 && !['wall', 'landform', 'ground'].includes(o.role)).map(o => o.name) });
}
console.log(JSON.stringify(rows, null, 1));
