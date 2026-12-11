// Finds the flat top of table-like models and records it as their support surface in src/data/model_library.json:
//   supportTriangles — the free part of the top, in the model's own x/z as fractions of its width and depth (as for the first tables);
//   supportHeight    — where that top is, as a fraction of the model's height (omitted when it is the very top, i.e. 1).
// The world-set furniture (110 models: workbenches, counters, desks, display stands) was registered without any, so a request to put
// something ON one of them could never be satisfied: the item was reported as floating however it was placed. Most of these have their
// working top part-way up (a pegboard, shelf or monitor rises behind it), which is why the height is recorded too.
// Only what the model really offers is recorded: the largest horizontal, upward-facing plane between 40 cm and 1.5 m above the floor (and over a third of the model high: a pot or a roof is not a table) and
// below the top of the model, cut into 12 cm cells; a cell is free when nothing of the model stands within 30 cm above it (a vise, a
// microscope, a pegboard). A plane whose free part is too small to put anything on records nothing.
// Run: node tools/build_native_support_surfaces.mjs [--write]   (without --write it only prints what it would record)
import { readFile, writeFile } from 'node:fs/promises';
import { Vector3, Raycaster } from 'three';
import { loadGLBGeometry } from './load_glb_geometry.mjs';
import { measureVisibleModel } from '../src/core/modelSizing.js';

export const CELL = 0.12, CLEARANCE = 0.3, MIN_HEIGHT_M = 0.4, MAX_HEIGHT_M = 1.5, MIN_HEIGHT_SHARE = 0.35, MIN_FREE_M2 = 0.12, MIN_FREE_SHARE = 0.25, LEVEL_TOLERANCE = 0.004;

// Every horizontal, upward-facing triangle of the model, grouped by height (millimetres above the model's bottom).
export function horizontalPlanes(scene, measured) {
  const planes = new Map();
  scene.updateMatrixWorld(true);
  scene.traverse(child => {
    if (!child.isMesh) return;
    const position = child.geometry.attributes.position, indices = child.geometry.index;
    for (let i = 0; i < (indices?.count || position.count); i += 3) {
      const points = [0, 1, 2].map(k => new Vector3().fromBufferAttribute(position, indices ? indices.getX(i + k) : i + k).applyMatrix4(child.matrixWorld));
      if (!points.every(p => Math.abs(p.y - points[0].y) < LEVEL_TOLERANCE * measured.size[1])) continue;
      const normal = points[1].clone().sub(points[0]).cross(points[2].clone().sub(points[0]));
      if (normal.y <= 1e-10) continue;
      const height = Math.round((points[0].y - measured.minY) * 1000) / 1000;
      const plane = planes.get(height) || { height, area: 0, triangles: [] };
      plane.area += normal.length() / 2;
      plane.triangles.push(points);
      planes.set(height, plane);
    }
  });
  return [...planes.values()];
}

const inTriangle = (p, [a, b, c]) => {
  const d = (u, v, w) => (u.x - w.x) * (v.z - w.z) - (v.x - w.x) * (u.z - w.z);
  const d1 = d(p, a, b), d2 = d(p, b, c), d3 = d(p, c, a);
  return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0));
};

// The free cells of one plane, merged along x into rectangles (two triangles each), in fractions of the model's width and depth.
export function freeTop(scene, measured, plane) {
  const meshes = [];
  scene.traverse(child => { if (child.isMesh) meshes.push(child); });
  const raycaster = new Raycaster(), up = new Vector3(0, 1, 0);
  const minX = measured.center[0] - measured.size[0] / 2, minZ = measured.center[2] - measured.size[2] / 2;
  const columns = Math.ceil(measured.size[0] / CELL), rows = Math.ceil(measured.size[2] / CELL);
  const y = measured.minY + plane.height;
  const free = [];
  for (let r = 0; r < rows; r++) {
    const row = [];
    for (let c = 0; c < columns; c++) {
      const p = new Vector3(minX + (c + 0.5) * CELL, y, minZ + (r + 0.5) * CELL);
      if (!plane.triangles.some(t => inTriangle(p, t))) { row.push(false); continue; }
      raycaster.set(new Vector3(p.x, y + 0.003, p.z), up);
      raycaster.far = CLEARANCE;
      row.push(raycaster.intersectObjects(meshes, false).length === 0);
    }
    free.push(row);
  }
  const triangles = [];
  let cells = 0;
  const to = (x, z) => [+((x - measured.center[0]) / measured.size[0]).toFixed(4), +((z - measured.center[2]) / measured.size[2]).toFixed(4)];
  for (let r = 0; r < rows; r++) for (let c = 0; c < columns; c++) {
    if (!free[r][c]) continue;
    let end = c;
    while (end + 1 < columns && free[r][end + 1]) end++;
    cells += end - c + 1;
    const x0 = minX + c * CELL, x1 = Math.min(minX + (end + 1) * CELL, minX + measured.size[0]), z0 = minZ + r * CELL, z1 = Math.min(minZ + (r + 1) * CELL, minZ + measured.size[2]);
    triangles.push([to(x0, z0), to(x1, z0), to(x1, z1)], [to(x0, z0), to(x1, z1), to(x0, z1)]);
    c = end;
  }
  return { triangles, area: cells * CELL * CELL };
}

// The plane to record, or null: the largest free top between 40 cm and the model's top (the higher one when two are equal).
export function chooseSupport(scene, measured) {
  const footprint = measured.size[0] * measured.size[2];
  let best = null;
  for (const plane of horizontalPlanes(scene, measured).filter(p => p.height >= MIN_HEIGHT_M && p.height <= MAX_HEIGHT_M && p.height >= measured.size[1] * MIN_HEIGHT_SHARE && p.height <= measured.size[1] + 1e-6 && p.area >= MIN_FREE_M2)) {
    const free = freeTop(scene, measured, plane);
    if (free.area < MIN_FREE_M2 || free.area < footprint * MIN_FREE_SHARE) continue;
    if (!best || free.area > best.area + 1e-6 || Math.abs(free.area - best.area) <= 1e-6 && plane.height > best.height) best = { ...free, height: plane.height };
  }
  return best && { ...best, fraction: +Math.min(1, best.height / measured.size[1]).toFixed(4) };
}

if (process.argv[1] && process.argv[1].endsWith('build_native_support_surfaces.mjs')) {
  const write = process.argv.includes('--write');
  const libraryPath = 'src/data/model_library.json';
  const library = JSON.parse(await readFile(libraryPath, 'utf8'));
  const rows = [];
  for (const [key, info] of Object.entries(library)) {
    if (!/^prop\//.test(key) || info.category !== 'furniture' || info.supportTriangles || !/^world-set/.test(info.pack || '')) continue;
    const scene = await loadGLBGeometry(await readFile(`public/prop/${key.split('/')[1]}.glb`)), measured = measureVisibleModel(scene);
    if (!measured) continue;
    const found = chooseSupport(scene, measured);
    rows.push({ key, label: info.label, found });
    if (found && write) { info.supportTriangles = found.triangles; if (found.fraction < 0.9995) info.supportHeight = found.fraction; }
  }
  for (const { key, label, found } of rows.filter(r => r.found)) console.log(`○ ${key} ${label} 天板${found.area.toFixed(2)}m² 高さ${found.height}m (${Math.round(found.fraction * 100)}%) 三角形${found.triangles.length}`);
  console.log(`${rows.filter(r => r.found).length} of ${rows.length} world-set furniture models have a usable top${write ? ' (written)' : ' (dry run)'}`);
  if (write) await writeFile(libraryPath, `${JSON.stringify(library, null, 2)}\n`);
}
