import { BoxGeometry, CylinderGeometry, SphereGeometry, ConeGeometry, Shape, Path, ExtrudeGeometry } from 'three';
import { GENERATED_PRIMITIVES } from './generatedSurface.js';
import { validateGeneratedProfile } from './generatedProfile.js';

// The same geometry is rendered and exported. Normalized unit shapes are scaled
// in all three axes so size is the actual width/height/depth, even for ellipsoids.
export function generatedPrimitiveGeometry(type, size, profile) {
  if (!GENERATED_PRIMITIVES.includes(type) || !Array.isArray(size) || size.length !== 3 || !size.every(v => Number.isFinite(v) && v > 0)) throw new Error('生成部材の形と実寸が不正です。');
  let geometry;
  if (type === 'extrusion') {
    const valid = validateGeneratedProfile(profile), shape = new Shape();
    const trace = (path, polygon) => { path.moveTo(...polygon[0]); for (const p of polygon.slice(1)) path.lineTo(...p); path.closePath(); return path; };
    trace(shape, valid.outline); shape.holes = valid.holes.map(hole => trace(new Path(), hole));
    geometry = new ExtrudeGeometry(shape, { depth: 1, bevelEnabled: false, steps: 1 });
    geometry.translate(0, 0, -.5);
    // One appearance for caps and sides, matching the other generated parts.
    geometry.clearGroups();
  } else geometry = type === 'box' ? new BoxGeometry(1, 1, 1) : type === 'cylinder' ? new CylinderGeometry(.5, .5, 1, 32) : type === 'sphere' ? new SphereGeometry(.5, 32, 24) : new ConeGeometry(.5, 1, 32);
  geometry.scale(...size);
  geometry.computeBoundingBox();
  return geometry;
}
