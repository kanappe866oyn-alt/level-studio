import { normalizeConnectionSpec, resolveFloor } from './stairConnection.js';
import { applyConnection } from './connectionKinds.js';
import { getBounds } from './spatialGeometry.js';

// Where a generated road meets the stage: both ends of every ground-level road (not terraces), as [x, z].
export function roadEndsOf(terrainCompilation) {
  const paths = terrainCompilation?.source?.paths;
  if (!Array.isArray(paths)) return [];
  return paths.filter(p => p && p.from !== 'terrace' && Array.isArray(p.points) && p.points.length >= 2)
    .flatMap(p => [p.points[0], p.points.at(-1)]).filter(q => q && Number.isFinite(q.x) && Number.isFinite(q.z)).map(q => [q.x, q.z]);
}

// The AI's connections, built one by one with the same placement and the same walking check a person's confirmed proposal gets.
// A connection that cannot be built is reported (with the reasons) and the stage goes on: the walking check that follows still
// builds a plain stair to any floor that would otherwise stay out of reach.
export function roadPathsOf(terrainCompilation) {
  const paths = terrainCompilation?.source?.paths;
  return Array.isArray(paths) ? paths.filter(p => p && p.from !== 'terrace' && Array.isArray(p.points)).map(p => ({ points: p.points })) : [];
}

export function applyGeneratedConnections(objects, specs, { normalize = x => x, validate = () => true, roadEnds = [], roadPaths = [] } = {}) {
  const report = [], changes = [];
  let current = objects;
  const seen = new Set();
  (Array.isArray(specs) ? specs : []).slice(0, 8).forEach((raw, index) => {
    const spec = normalizeConnectionSpec(raw);
    if (spec.error) { report.push({ index, requested: raw, status: 'invalid', issues: [spec.error] }); return; }
    const key = `${spec.fromId}>${spec.toId}`;
    if (seen.has(key)) { report.push({ index, requested: spec, status: 'duplicate', issues: [`${key}は既に指定されている`] }); return; }
    seen.add(key);
    // A stair the model also drew itself beside the upper floor would stand in the way of the computed one: it is replaced, not doubled.
    const upper = resolveFloor(current, spec.toId, 'to').floor;
    const nearby = upper ? (b => current.filter(o => o.role === 'climb' && o.variant !== 2 && !o.connection && Array.isArray(o.pos) && (c => c.maxX >= b.minX - 6 && c.minX <= b.maxX + 6 && c.maxZ >= b.minZ - 6 && c.minZ <= b.maxZ + 6)(getBounds(o))))(getBounds(upper)) : [];
    let built = nearby.length ? applyConnection(current.filter(o => !nearby.includes(o)), spec, { normalize, validate, roadEnds, roadPaths, id: spec.id }) : null;
    // A computed stair of a single low step is no better than a real flight the model drew for the same place: that one is kept.
    const trivial = built?.applied && built.plan.summary.rise < 0.8 && nearby.some(o => o.size[1] >= built.plan.summary.rise + 0.4);
    if (trivial) { report.push({ index, requested: spec, status: 'kept-existing', summary: built.plan.summary, issues: [`計算した階段は高さ${built.plan.summary.rise}mの小さな段だけで、同じ場所にモデルが置いた階段（${nearby.map(o => o.id).join('、')}）の方が実質的なため、そちらを残した。`] }); return; }
    if (built?.applied) built.changes.forEach(c => { c.replaced = nearby.map(o => o.id); });
    else built = applyConnection(current, spec, { normalize, validate, roadEnds, roadPaths, id: spec.id });
    if (built.applied) {
      current = built.objects; changes.push(...built.changes);
      report.push({ index, requested: spec, status: built.plan.fallbackFrom ? 'built-other-shape' : 'built', summary: built.plan.summary, checks: built.plan.checks.map(({ id, passed, detail }) => ({ id, passed, detail })), passed: built.plan.passed, issues: built.plan.issues });
    } else report.push({ index, requested: spec, status: built.plan.noStairNeeded ? 'not-needed' : 'unmet', issues: built.plan.issues });
  });
  return { objects: current, changes, report };
}

// Stairs the model drew by hand for floors that `connections` also join (matched by the floors it names, or, when it names none, by standing within
// a few metres of the upper floor). They are kept and assembled like any stair; if the connection is then built, it replaces them; and where
// assembly cannot place one of them, it is dropped instead of failing the stage, since the computed stair takes its place.
export function stairsCoveredByConnections(draft) {
  const specs = (Array.isArray(draft?.connections) ? draft.connections : []).map(normalizeConnectionSpec).filter(s => !s.error);
  if (!specs.length || !Array.isArray(draft?.objects)) return new Set();
  const byId = new Map(draft.objects.map(o => [o?.id, o]));
  const near = (stair, upper) => {
    if (!upper || !Array.isArray(upper.pos) || !Array.isArray(upper.size) || !Array.isArray(stair.pos)) return false;
    const dx = Math.max(0, Math.abs(stair.pos[0] - upper.pos[0]) - upper.size[0] / 2), dz = Math.max(0, Math.abs(stair.pos[2] - upper.pos[2]) - upper.size[2] / 2);
    return Math.hypot(dx, dz) <= 6;
  };
  return new Set(draft.objects.filter(o => o?.role === 'climb' && o.variant !== 2 && !o.designFeature &&
    specs.some(s => o.stairTo ? (o.stairTo === s.toId || (byId.get(s.toId)?.role === 'building' && near(o, byId.get(o.stairTo)))) : near(o, byId.get(s.toId)))).map(o => o.id));
}
