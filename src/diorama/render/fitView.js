import { Vector3 } from 'three';

// Keep the request's viewing direction, but aim at the island and pull in until the corners of its pieces just
// fit the canvas (the fixed distances cut the island off on some screens and left half the frame empty on others).
// A few rounds of real projection: re-centre the projected spread, then scale the distance to the margin.
export function fitView(request, camera, margin = 0.92) {
  const { min, max } = request.bounds;
  const dir = new Vector3(...request.position).sub(new Vector3(...request.target)).normalize();
  const right = new Vector3(0, 1, 0).cross(dir).normalize();
  const up = dir.clone().cross(right).normalize();
  const pts = request.points?.length ? request.points.map(p => new Vector3(...p)) : [];
  if (!pts.length) for (const x of [min[0], max[0]]) for (const y of [min[1], max[1]]) for (const z of [min[2], max[2]]) pts.push(new Vector3(x, y, z));
  const cam = camera.clone();
  const aim = new Vector3((min[0] + max[0]) / 2, (min[1] + Math.min(max[1], 12)) / 2, (min[2] + max[2]) / 2);
  let dist = new Vector3(...request.position).distanceTo(new Vector3(...request.target));
  const v = new Vector3();
  // the edit bar covers the bottom of the canvas: aim the frame's centre a little above the middle
  const lift = 0.06;
  for (let round = 0; round < 6; round++) {
    cam.position.copy(aim).addScaledVector(dir, dist);
    cam.up.set(0, 1, 0);
    cam.lookAt(aim);
    cam.updateMatrixWorld(true);
    cam.updateProjectionMatrix();
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const p of pts) {
      v.copy(p).project(cam);
      x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y);
    }
    const spread = Math.max((x1 - x0) / 2, (y1 - y0) / 2 / (1 - lift));
    const halfH = dist * Math.tan((camera.fov * Math.PI) / 360);
    const halfW = halfH * (camera.aspect || 1);
    // shift the aim so the spread is centred (lifted a little), in world units at the aim's depth
    aim.addScaledVector(right, ((x0 + x1) / 2) * halfW).addScaledVector(up, ((y0 + y1) / 2 - lift) * halfH);
    dist *= spread / margin;
  }
  const position = aim.clone().addScaledVector(dir, dist);
  if (fits(pts, cam, position, aim, margin, lift)) return { position: position.toArray(), target: aim.toArray() };
  return steadyFit(pts, cam, dir, right, up, min, max, margin, lift, camera);
}

// (2026-12-09, docs chapter 66) did the rounds settle: no corner behind the camera, and the corners' spread about the
// margin (not far inside it: a long island's rounds swung and stopped with it a third of the frame)
function fits(pts, cam, position, aim, margin, lift) {
  cam.position.copy(position); cam.up.set(0, 1, 0); cam.lookAt(aim); cam.updateMatrixWorld(true); cam.updateProjectionMatrix();
  const v = new Vector3();
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const p of pts) { v.copy(p).project(cam); if (v.z >= 1) return false; x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); }
  const spread = Math.max((x1 - x0) / 2, (y1 - y0) / 2 / (1 - lift));
  return spread > margin * 0.85 && spread < margin * 1.15;
}

// (the same chapter) where the rounds above do not settle (a long island seen along its length: from the request's
// 80 m its near corners were behind the camera, their projection flipped, and the rounds ran away to 9 km): the
// distance is found by halving, the aim re-centred at each distance tried
function steadyFit(pts, cam, dir, right, up, min, max, margin, lift, camera) {
  const v = new Vector3();
  const diag = new Vector3(...max).sub(new Vector3(...min)).length();
  const at = dist => {
    const aim = new Vector3((min[0] + max[0]) / 2, (min[1] + Math.min(max[1], 12)) / 2, (min[2] + max[2]) / 2);
    let spread = Infinity;
    for (let round = 0; round < 5; round++) {
      cam.position.copy(aim).addScaledVector(dir, dist); cam.up.set(0, 1, 0); cam.lookAt(aim); cam.updateMatrixWorld(true); cam.updateProjectionMatrix();
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, behind = false;
      for (const p of pts) { v.copy(p).project(cam); if (v.z >= 1) behind = true; x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); }
      if (behind) return { aim, spread: Infinity };
      spread = Math.max((x1 - x0) / 2, (y1 - y0) / 2 / (1 - lift));
      const halfH = dist * Math.tan((camera.fov * Math.PI) / 360), halfW = halfH * (camera.aspect || 1);
      aim.addScaledVector(right, ((x0 + x1) / 2) * halfW).addScaledVector(up, ((y0 + y1) / 2 - lift) * halfH);
    }
    return { aim, spread };
  };
  let lo = diag * 0.2, hi = diag * 6;
  for (let i = 0; i < 30; i++) { const mid = (lo + hi) / 2; if (at(mid).spread > margin) lo = mid; else hi = mid; }
  const { aim } = at(hi);
  return { position: aim.clone().addScaledVector(dir, hi).toArray(), target: aim.toArray() };
}
