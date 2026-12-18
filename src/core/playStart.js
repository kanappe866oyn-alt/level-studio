import { isWalkable, surfaceTop, WALKING,worldXZ } from './spatialGeometry.js';

// A saved dummy at Y=0 can be inside the generated relief. Walking cannot
// climb out from underneath it; resolve the initial feet before gravity and
// store that same safe position as the recovery point.
export function resolvePlayStart(objects, world, requested) {
  const [x, y, z] = requested;
  // A deliberately placed diver starts at its requested depth. Ordinary water
  // and FPS still use the established dry-floor search.
  if (world.waterAt?.(x,z,y)?.waterKind === 'dive' && !world.blocked(x,z,y,false) && !world.dangerous(x,z,y)) return [...requested];
  const floor = world.floor(x, z, y);
  if (Number.isFinite(floor) && Math.abs(floor - y) <= WALKING.stepHeight && !world.dangerous(x, z, floor) && !world.waterAt?.(x,z,floor)) return [x, floor, z];
  // (2026-12-10, docs chapter 72) a generated stage is one object whose floors are its collision parts: without them
  // nothing was found and a start next to a post (a pier's bollard, island seed 12 of 「島をまるごと歩きたい」) stayed in
  // the post, where the walker fell through the island at once
  const surfaces = [...objects.filter(isWalkable), ...(world.parts || []).filter(p => p.dioramaOwner && isWalkable(p))];
  const at = (px, pz) => surfaces.map(o => surfaceTop(o, px, pz)).filter(Number.isFinite)
    .filter(h => !world.blocked(px, pz, h) && !world.dangerous(px, pz, h) && !world.waterAt?.(px,pz,h))
    .sort((a, b) => Math.abs(a - y) - Math.abs(b - y))[0];
  const same = at(x, z);
  if (Number.isFinite(same)) return [x, same, z];
  for (const radius of [.75, 1.5, 3, 6, 9]) {
    const candidates = Array.from({ length: 16 }, (_, i) => {
      const angle = i * Math.PI / 8, px = x + Math.sin(angle) * radius, pz = z + Math.cos(angle) * radius;
      return [px, at(px, pz), pz];
    }).filter(p => Number.isFinite(p[1])).sort((a, b) => Math.abs(a[1] - y) - Math.abs(b[1] - y));
    if (candidates.length) return candidates[0];
  }
  // A newly generated/imported flat floor may be far from the previous scene's
  // reference position. Search actual floor interiors after the local search.
  const remote=surfaces.flatMap(s=>[0,-.25,.25,-.4,.4].flatMap(u=>[0,-.25,.25,-.4,.4].map(v=>{
    const [px,pz]=worldXZ(s,s.size[0]*u,s.size[2]*v);return [px,at(px,pz),pz];
  }))).filter(p=>Number.isFinite(p[1])).sort((a,b)=>Math.hypot(a[0]-x,a[2]-z)-Math.hypot(b[0]-x,b[2]-z)||Math.abs(a[1]-y)-Math.abs(b[1]-y));
  if(remote.length)return remote[0];
  return [...requested];
}
