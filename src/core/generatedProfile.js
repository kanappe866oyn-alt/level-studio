import { ShapeUtils, Vector2 } from 'three';

const epsilon = 1e-9;
const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
const onSegment = (p, a, b) => Math.abs(cross(a, b, p)) < epsilon && p.every((v, i) => v >= Math.min(a[i], b[i]) - epsilon && v <= Math.max(a[i], b[i]) + epsilon);
function intersects(a, b, c, d) {
  const ab = [cross(a, b, c), cross(a, b, d)], cd = [cross(c, d, a), cross(c, d, b)];
  return ab[0] * ab[1] < -epsilon && cd[0] * cd[1] < -epsilon || onSegment(c, a, b) || onSegment(d, a, b) || onSegment(a, c, d) || onSegment(b, c, d);
}
function contains(polygon, p) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i], b = polygon[j];
    if (onSegment(p, a, b)) return false;
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside;
}
const edges = polygon => polygon.map((a, i) => [a, polygon[(i + 1) % polygon.length]]);

export function validateGeneratedProfile(profile, object) {
  if (object && (object.type !== 'extrusion' || object.role !== 'prop' || object.customModelUrl)) throw new Error('profileは生成propのextrusion専用です。');
  if (!profile || !Array.isArray(profile.outline) || !Array.isArray(profile.holes) || profile.holes.length > 6) throw new Error('profileにoutlineとholes（最大6個）が必要です。');
  const polygons = [profile.outline, ...profile.holes];
  for (const polygon of polygons) {
    if (!Array.isArray(polygon) || polygon.length < 3 || polygon.length > 32 || !polygon.every(p => Array.isArray(p) && p.length === 2 && p.every(v => Number.isFinite(v) && Math.abs(v) <= .5))) throw new Error('輪郭は3〜32点のXY座標（各-0.5〜0.5）で指定してください。終点を重複させません。');
    const lines = edges(polygon);
    for (let i = 0; i < lines.length; i++) {
      if (lines[i][0].every((v, k) => Math.abs(v - lines[i][1][k]) < epsilon)) throw new Error('輪郭の連続する点が重複しています。');
      for (let j = i + 1; j < lines.length; j++) if (j !== i + 1 && !(i === 0 && j === lines.length - 1) && intersects(...lines[i], ...lines[j])) throw new Error('輪郭が自己交差しています。');
    }
    const area = polygon.reduce((sum, a, i) => sum + a[0] * polygon[(i + 1) % polygon.length][1] - a[1] * polygon[(i + 1) % polygon.length][0], 0);
    if (Math.abs(area) < 1e-6) throw new Error('輪郭に面積がありません。');
  }
  for (let axis = 0; axis < 2; axis++) if (Math.abs(Math.min(...profile.outline.map(p => p[axis])) + .5) > 1e-6 || Math.abs(Math.max(...profile.outline.map(p => p[axis])) - .5) > 1e-6) throw new Error('outlineのXY各軸の最小値を-0.5、最大値を0.5にしてsizeと実寸を一致させてください。');
  for (let i = 1; i < polygons.length; i++) {
    if (!polygons[i].every(p => contains(profile.outline, p))) throw new Error('穴は外周の内側へ離して配置してください。底へ開いた開口はoutlineの切り欠きで表します。');
    for (let j = 0; j < i; j++) {
      if (edges(polygons[i]).some(a => edges(polygons[j]).some(b => intersects(...a, ...b))) || j > 0 && (contains(polygons[j], polygons[i][0]) || contains(polygons[i], polygons[j][0]))) throw new Error('穴同士・穴と外周の交差や入れ子は使えません。');
    }
  }
  return { outline: profile.outline.map(p => [...p]), holes: profile.holes.map(hole => hole.map(p => [...p])) };
}

const triangleCache = new WeakMap();
export function profileTriangles(profile) {
  if (!triangleCache.has(profile)) {
    const contour = profile.outline.map(p => new Vector2(...p)), holes = profile.holes.map(h => h.map(p => new Vector2(...p)));
    const points = [...contour, ...holes.flat()];
    triangleCache.set(profile, ShapeUtils.triangulateShape(contour, holes).map(tri => tri.map(i => [points[i].x, points[i].y])));
  }
  return triangleCache.get(profile);
}

// The upright player's vertical rectangle against the solid triangulated cross
// section. Holes and bottom-open notches are absent from these triangles.
export function profileIntersectsRect(profile, minX, maxX, minY, maxY) {
  return profileTriangles(profile).some(tri => {
    for (const axis of [[1, 0], [0, 1], ...edges(tri).map(([a, b]) => [a[1] - b[1], b[0] - a[0]])]) {
      const projected = tri.map(p => p[0] * axis[0] + p[1] * axis[1]);
      const center = (minX + maxX) / 2 * axis[0] + (minY + maxY) / 2 * axis[1];
      const radius = (maxX - minX) / 2 * Math.abs(axis[0]) + (maxY - minY) / 2 * Math.abs(axis[1]);
      if (Math.max(...projected) <= center - radius + epsilon || Math.min(...projected) >= center + radius - epsilon) return false;
    }
    return true;
  });
}
