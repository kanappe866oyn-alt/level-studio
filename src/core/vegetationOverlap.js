import {isGeneratedPrimitive} from './generatedSurface.js';

// Review-only. A shipped tree or plant is drawn inside a box that is mostly leaves: shrubs grow under canopies, grass
// clumps overlap each other, a bush leans on a wall. Counting every box overlap flooded gardens with candidates
// (about three quarters of all candidates in recorded projects were plant+plant or plant+tree).
// What is a real defect is the solid core of a plant or the trunk of a tree passing through something else, so the review
// uses that core, and two plants, or a plant and a tree, never count against each other. Walking collision is unchanged.
const CORE={tree:.3,plant:.6};
export const isSoftVegetation=o=>o.role in CORE&&o.type==='box'&&!o.customModelUrl&&!o.surface&&!o.profile&&!isGeneratedPrimitive(o);
export const vegetationMayOverlap=(a,b)=>isSoftVegetation(a)&&isSoftVegetation(b)&&!(a.role==='tree'&&b.role==='tree');
export const vegetationCoreFactor=o=>CORE[o.role]||1;
export const vegetationCoreSize=o=>[o.size[0]*CORE[o.role],o.size[1],o.size[2]*CORE[o.role]];
export function vegetationCollisionParts(o,parts){
  if(!isSoftVegetation(o)||parts.length!==1||parts[0]!==o)return parts;
  return [{...o,size:vegetationCoreSize(o)}];
}
