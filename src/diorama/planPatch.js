// (2026-12-07, docs chapter 63) The plan's changes made by "1文で作り直す" (regenerate.js), stored on the stage's terrain
// piece so undo and saving carry them: the places the checks walk to, a rebuilt building's floor plan, and for a building
// rebuilt by the generator the request it was built from (its own checks, e.g. every room reached, are taken from that
// build, moved to where the building stands). generate.js registers the builder here (no import cycle).
let build = null;
export function registerPlanBuilder(fn) { build = fn; }
const cache = new Map();
function donorPlan(request) {
  const key = JSON.stringify(request);
  if (!cache.has(key)) { try { cache.set(key, build ? build(request).plan : null); } catch { cache.set(key, null); } if (cache.size > 12) cache.delete(cache.keys().next().value); }
  return cache.get(key);
}
// a plan's own checks looked up `d` (x, z) further along
export function shiftedChecks(checks, d) {
  if (!checks) return null;
  const [dx, dz] = d;
  const sp = p => [p[0] + dx, p[1], p[2] + dz];
  return ctx => checks({
    ...ctx,
    at: p => ctx.at(sp(p)),
    see: (a, b) => ctx.see(sp(a), sp(b)),
    search: (from, opts = {}) => ctx.search(from, { ...opts, ...(opts.allow ? { allow: (x, y, z) => opts.allow(x - dx, y, z - dz) } : {}), ...(opts.blockedNodes ? { blockedNodes: n => opts.blockedNodes({ ...n, x: n.x - dx, z: n.z - dz }) } : {}) }),
    nav: { ...ctx.nav, nodeAt: (x, z, ...rest) => ctx.nav.nodeAt(x + dx, z + dz, ...rest), nearest: (x, z, ...rest) => ctx.nav.nearest(x + dx, z + dz, ...rest) },
  });
}
export function effectivePlan(plan, objects = []) {
  if (!plan) return plan;
  const patch = objects.find(o => o?.role === 'diorama' && o.diorama?.planPatch)?.diorama.planPatch;
  if (!patch) return plan;
  const out = { ...plan, ...(patch.districts ? { districts: patch.districts } : {}), ...(patch.floorGraph ? { floorGraph: patch.floorGraph } : {}), ...(patch.floorGraphs ? { floorGraphs: patch.floorGraphs } : {}) };
  if (patch.noCustom) delete out.customChecks;
  if (patch.donor) {
    const donor = donorPlan(patch.donor.request);
    if (donor) {
      out.customChecks = shiftedChecks(donor.customChecks, patch.donor.shift);
      if (patch.donor.landmark && donor.anchors?.landmarkTop) { const [x, y, z] = donor.anchors.landmarkTop; out.anchors = { ...out.anchors, landmarkTop: [x + patch.donor.shift[0], y, z + patch.donor.shift[1]] }; }
      if (!out.customChecks) delete out.customChecks;
    }
  }
  return out;
}
