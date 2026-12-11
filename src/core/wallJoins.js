import {isSpatialRailing} from './railingParts.js';
import {isUpright} from './spatialGeometry.js';

// Two straight wall segments that meet at a right angle with one end finishing
// inside the other's thickness (a corner or a T) overlap only in the small
// thickness-by-thickness joint. That is how the pieces are built, not a collision.
// A wall passing through another, or a skewed or short slab, stays a candidate.
const plain=o=>o.role==='wall'&&o.type==='box'&&!o.customModelUrl&&!o.profile&&!isSpatialRailing(o)&&isUpright(o)&&o.size.every(n=>n>0);
function axes(o){
  const yaw=o.rot?.[1]||0,c=Math.cos(yaw),s=Math.sin(yaw),alongX=o.size[0]>=o.size[2];
  const [long,thin]=alongX?[o.size[0],o.size[2]]:[o.size[2],o.size[0]];
  return {long:alongX?[c,-s]:[s,c],half:long/2,thick:thin/2,ratio:long/thin};
}
export function isWallEndJoin(a,b,eps=.02){
  if(!plain(a)||!plain(b))return false;
  const A=axes(a),B=axes(b);
  if(A.ratio<2||B.ratio<2||A.thick>.3||B.thick>.3||Math.abs(A.long[0]*B.long[0]+A.long[1]*B.long[1])>.02)return false;
  const dx=b.pos[0]-a.pos[0],dz=b.pos[2]-a.pos[2];
  const u=dx*A.long[0]+dz*A.long[1],v=dx*B.long[0]+dz*B.long[1]; // b's centre along a's axis, a's centre (negated) along b's axis
  const endOfAInsideB=Math.abs(Math.abs(u)-A.half)<=B.thick+eps&&Math.abs(u)>=A.half-B.thick-eps&&Math.abs(v)<=B.half+eps;
  const endOfBInsideA=Math.abs(Math.abs(v)-B.half)<=A.thick+eps&&Math.abs(v)>=B.half-A.thick-eps&&Math.abs(u)<=A.half+eps;
  return endOfAInsideB||endOfBInsideA;
}

// Fence, barricade and wall-of-sandbag parts of one catalogue model laid end to end (a run of 4.4 m stakes set 4.3 m apart, or a run with
// a corner part at its end): the ends overlap by a hair along the line. That is how the run is built, not a collision. Only the same
// model (or a part and its corner), upright, in line, overlapping at most 25 cm or 6% of the part's length at the end, counts.
const LINE_ROLES = new Set(['barrier', 'cover']);
const catalogueLine = o => LINE_ROLES.has(o.role) && o.type === 'box' && !o.customModelUrl && !o.surface && !o.profile && isUpright(o) && o.size.every(n => n > 0);
export function isRunJoin(a, b) {
  if (a.role !== b.role || !catalogueLine(a) || !catalogueLine(b) || a.variant === undefined || b.variant === undefined) return false;
  const A = axes(a), B = axes(b);
  const parallel = Math.abs(A.long[0] * B.long[0] + A.long[1] * B.long[1]) > .98;
  const dx = b.pos[0] - a.pos[0], dz = b.pos[2] - a.pos[2];
  if (parallel) {
    if (a.variant !== b.variant && Math.abs(A.half - B.half) > Math.max(A.half, B.half) * .6) return false;
    const along = Math.abs(dx * A.long[0] + dz * A.long[1]), across = Math.abs(-dx * A.long[1] + dz * A.long[0]);
    const overlap = A.half + B.half - along;
    return across <= Math.min(A.thick, B.thick) * .5 + .05 && overlap > 0 && overlap <= Math.max(.25, .06 * Math.min(A.half, B.half) * 2);
  }
  return false;
}
