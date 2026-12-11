import { readFileSync, writeFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import { checkCollisions } from '../src/core/rules.js';
import { analyzeWalkability } from '../src/core/walkability.js';
import { recheckSpatialStage } from '../src/core/spatialRecheck.js';
import { createSpatialWorld } from '../src/core/spatialGeometry.js';

const label = process.argv[2] || 'current';
if (!/^[a-z-]+$/.test(label)) throw new Error('Invalid benchmark label');
const project = JSON.parse(readFileSync('output/spatial-terrain-foundation.json', 'utf8'));
const result = { objects: project.objects.length, providerRequests: 0, measurements: [] };
const measure = (name, action) => {
  const start = performance.now(), value = action(), ms = performance.now() - start;
  result.measurements.push({ name, ms, value });
  console.log(`${name}: ${ms.toFixed(1)} ms`);
};
measure('collision-count', () => checkCollisions(project.objects));
measure('world-queries', () => {
  const world = createSpatialWorld(project.objects);
  let finite = 0, blocked = 0, danger = 0, sum = 0;
  for (let i = 0; i < 4000; i++) {
    const x = -50 + (i * 17 % 1400) / 20, z = -20 + (i * 23 % 1000) / 20, y = i % 3 * 2;
    const floor = world.floor(x, z, y);
    if (Number.isFinite(floor)) { finite++; sum += floor; }
    if (world.blocked(x, z, y)) blocked++;
    if (world.dangerous(x, z, y)) danger++;
  }
  return { finite, sum, blocked, danger };
});
measure('navigation', () => analyzeWalkability(project.objects, { maxCells: 125000 }));
measure('saved-recheck', () => recheckSpatialStage(project.objects, project.metadata.design_rationale.spatial_design));
writeFileSync(`output/spatial-checks-${label}.json`, JSON.stringify(result, null, 2));
