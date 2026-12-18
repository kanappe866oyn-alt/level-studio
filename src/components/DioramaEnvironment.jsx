// Lighting, backdrop and camera for diorama stages: a warm key light with soft shadows over the whole island,
// a sky/ground fill, gently moving water, and a camera rig for the overview shot.
import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Object3D, Vector3, Color, SphereGeometry, BackSide, BufferAttribute, Raycaster } from 'three';
import { areaAt, skyColorToward, areasCenter } from '../diorama/areas.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { updateLiquids, liquidNight } from '../diorama/render/geometry.js';
import { fitView } from '../diorama/render/fitView.js';

// (2026-11-18, docs chapter 43) `areas`: the stages of a joined world (diorama/areas.js). Then the sky is a dome coloured
// by direction (each island under its own sky), and the light, fog and stars follow the area the camera stands over in
// test play (the first area's in the overview). Without areas nothing changes.
export function DioramaEnvironment({ env, quality, areas = [], playing = false }) {
  const light = env.light || {};
  const target = useMemo(() => { const o = new Object3D(); o.position.set(0, 0, -2); return o; }, []);
  const shadowSize = Math.max(2048, quality?.shadowSize || 2048);
  const nightRef = useRef(null), hemiRef = useRef(null), sunRef = useRef(null), fillRef = useRef(null), starsRef = useRef(null), activeRef = useRef(null);
  const tmp = useMemo(() => new Color(), []);
  useFrame(({ clock, scene, camera }) => {
    if (scene.environmentIntensity !== 0.6) scene.environmentIntensity = 0.6;
    if (areas.length) {
      const a = playing ? areaAt(areas, camera.position.x, camera.position.z) : areas[0];
      const e = a?.env || env, l = e.light || {};
      const k = activeRef.current === null ? 1 : 0.06; // ease into the next area's light over about a second
      activeRef.current = a?.index ?? 0;
      if (hemiRef.current) { hemiRef.current.color.lerp(tmp.set(l.sky || '#dfe9ff'), k); hemiRef.current.groundColor.lerp(tmp.set(l.ground || '#6a5a4a'), k); hemiRef.current.intensity += ((l.hemiI ?? 1.3) * 0.72 - hemiRef.current.intensity) * k; }
      if (sunRef.current) { sunRef.current.color.lerp(tmp.set(l.sun || '#fff0d8'), k); sunRef.current.intensity += ((l.sunI ?? 2.6) * 1.25 - sunRef.current.intensity) * k; }
      if (fillRef.current) fillRef.current.color.lerp(tmp.set(l.sky || '#cfe0ff'), k);
      if (scene.fog) scene.fog.color.lerp(tmp.set(e.sky?.bg || '#9fb4c8'), k);
      if (scene.background?.isColor) scene.background.lerp(tmp.set(e.sky?.bg || '#9fb4c8'), k);
      if (starsRef.current) starsRef.current.visible = !!e.sky?.stars;
    }
    const t = clock.elapsedTime;
    // water: wave drift, sky tint at low angles, and night dimming eased over about a second (diorama/render/geometry.js)
    const area = areas.length ? (playing ? areaAt(areas, camera.position.x, camera.position.z) : areas[0]) : null;
    const goal = liquidNight((area?.env || env).light);
    nightRef.current = nightRef.current === null ? goal : nightRef.current + (goal - nightRef.current) * 0.06;
    updateLiquids(t, nightRef.current, scene.fog?.color || (scene.background?.isColor ? scene.background : null));
    scene.userData.liquidFrame = t;
  });
  return (
    <>
      <primitive object={target} />
      <hemisphereLight ref={hemiRef} args={[light.sky || '#dfe9ff', light.ground || '#6a5a4a', (light.hemiI ?? 1.3) * 0.72]} />
      <ambientLight intensity={0.12} />
      <directionalLight
        ref={sunRef}
        castShadow={quality?.shadows !== false}
        position={[-38, 62, 34]}
        target={target}
        color={light.sun || '#fff0d8'}
        intensity={(light.sunI ?? 2.6) * 1.25}
        shadow-mapSize={[shadowSize, shadowSize]}
        shadow-camera-left={-60} shadow-camera-right={60} shadow-camera-top={52} shadow-camera-bottom={-52}
        shadow-camera-near={1} shadow-camera-far={220}
        shadow-bias={-0.0004} shadow-normalBias={0.05}
      />
      <directionalLight ref={fillRef} position={[45, 30, -40]} target={target} color={light.sky || '#cfe0ff'} intensity={0.45} />
      {areas.length ? <><AreaSkyDome areas={areas} /><group ref={starsRef} visible={!!env.sky?.stars}><Stars /></group></> : env.sky?.stars && <Stars />}
      {quality?.ssao && <AmbientOcclusion />}
    </>
  );
}

// Screen-space ambient occlusion (GTAO): soft contact shade where parts meet the floor, in corners and
// under roofs. Takes over the frame loop while mounted (priority 1); the light quality preset leaves it off.
function AmbientOcclusion() {
  const { gl, scene, camera, size } = useThree();
  const composerRef = useRef(null);
  useEffect(() => {
    const c = new EffectComposer(gl);
    c.addPass(new RenderPass(scene, camera));
    const ao = new GTAOPass(scene, camera, 1, 1);
    ao.output = GTAOPass.OUTPUT.Default;
    ao.blendIntensity = 0.85;
    ao.updateGtaoMaterial({ radius: 1.4, distanceExponent: 1.2, thickness: 1.2, scale: 1.1, samples: 12 });
    ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 12 });
    c.addPass(ao);
    c.addPass(new OutputPass());
    composerRef.current = c;
    return () => { composerRef.current = null; c.dispose(); };
  }, [gl, scene, camera]);
  useEffect(() => {
    const c = composerRef.current;
    if (!c) return;
    c.setPixelRatio(gl.getPixelRatio());
    c.setSize(size.width, size.height);
  }, [gl, scene, camera, size.width, size.height]);
  useFrame(() => {
    const c = composerRef.current;
    if (c) c.render(); else gl.render(scene, camera);
  }, 1);
  return null;
}

// a dome round the joined world: toward each island its own sky colour, lighter toward the horizon (not fogged)
function AreaSkyDome({ areas }) {
  const geometry = useMemo(() => {
    const g = new SphereGeometry(900, 48, 24);
    const pos = g.attributes.position, colors = new Float32Array(pos.count * 3), c = new Color(), white = new Color('#ffffff');
    const center = areasCenter(areas);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      c.set(skyColorToward(areas, center, x, z));
      const up = Math.max(0, y / 900);
      c.lerp(white, Math.max(0, 0.06 - up * 0.1));
      colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
    }
    g.setAttribute('color', new BufferAttribute(colors, 3));
    return g;
  }, [areas]);
  const center = useMemo(() => areasCenter(areas), [areas]);
  return <mesh geometry={geometry} position={[center[0], 0, center[1]]} renderOrder={-10}><meshBasicMaterial vertexColors side={BackSide} fog={false} depthWrite={false} /></mesh>;
}

function Stars() {
  const positions = useMemo(() => {
    const arr = new Float32Array(900 * 3);
    let s = 7;
    const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    for (let i = 0; i < 900; i++) {
      const th = r() * Math.PI * 2, ph = Math.acos(r() * 0.9 + 0.1), R = 380;
      arr[i * 3] = R * Math.sin(ph) * Math.cos(th); arr[i * 3 + 1] = R * Math.cos(ph); arr[i * 3 + 2] = R * Math.sin(ph) * Math.sin(th);
    }
    return arr;
  }, []);
  return (
    <points>
      <bufferGeometry><bufferAttribute attach="attributes-position" args={[positions, 3]} /></bufferGeometry>
      <pointsMaterial color="#ffffff" size={1.6} sizeAttenuation={false} fog={false} />
    </points>
  );
}

// The largest free rectangle of the canvas (px) for a stage of the given on-screen aspect (width / height): the
// candidates run between the canvas edges and the edges of the overlays (result card, play row, edit bar), and
// the one that lets the stage be drawn biggest wins (a nearly as good, roomier one is preferred). Null when nothing usable is left.
function largestFreeRect(width, height, avoid = [], aspect = 1.5, pad = 10) {
  const boxes = avoid.filter(b => b && b.w > 0 && b.h > 0).map(b => ({ x0: b.x - pad, y0: b.y - pad, x1: b.x + b.w + pad, y1: b.y + b.h + pad }));
  const clampX = v => Math.min(width, Math.max(0, v)), clampY = v => Math.min(height, Math.max(0, v));
  const xs = [...new Set([0, width, ...boxes.flatMap(b => [clampX(b.x0), clampX(b.x1)])])].sort((a, b) => a - b);
  const ys = [...new Set([0, height, ...boxes.flatMap(b => [clampY(b.y0), clampY(b.y1)])])].sort((a, b) => a - b);
  const found = [];
  for (let i = 0; i < xs.length; i++) for (let j = i + 1; j < xs.length; j++) {
    const x0 = xs[i], x1 = xs[j];
    if (x1 - x0 < 160) continue;
    for (let k = 0; k < ys.length; k++) for (let l = k + 1; l < ys.length; l++) {
      const y0 = ys[k], y1 = ys[l];
      if (y1 - y0 < 120) continue;
      if (boxes.some(b => b.x0 < x1 && x0 < b.x1 && b.y0 < y1 && y0 < b.y1)) continue;
      found.push({ x: x0, y: y0, w: x1 - x0, h: y1 - y0, score: Math.min((x1 - x0) / aspect, y1 - y0) });
    }
  }
  if (!found.length) return null;
  // within 20% of the biggest stage, the rectangle that keeps the stage nearest the middle of the canvas (2026-11-23, docs
  // chapter 47: in the exe the strip right of a tall card won by a few per cent and the stage sat off in the lower right),
  // then the roomiest
  const top = Math.max(...found.map(r => r.score));
  const diag = Math.hypot(width, height) || 1;
  const off = r => Math.hypot(r.x + r.w / 2 - width / 2, r.y + r.h / 2 - height / 2) / diag;
  const value = r => r.score / top - 0.6 * off(r) + 1e-9 * r.w * r.h;
  return found.filter(r => r.score >= top * 0.8).reduce((a, b) => (value(b) > value(a) ? b : a));
}

// fitView keeps the frame's centre this much above the middle (room for an edit bar it does not know about);
// here the edit bar is an obstacle of its own, so the rig gives fitView a rectangle that much taller and lower
const FIT_LIFT = 0.06;

function stagePoints(request) {
  const { min, max } = request.bounds;
  return request.points?.length ? request.points : [min[0], max[0]].flatMap(x => [min[1], max[1]].flatMap(y => [min[2], max[2]].map(z => [x, y, z])));
}

// projected spread of the stage's corners on a camera (normalised device coordinates)
function spread(points, cam) {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  const v = new Vector3();
  for (const p of points) { v.set(...p).project(cam); x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); }
  return { x0, x1, y0, y1 };
}

// Moves the editor camera to a requested view once per request.
// `avoid`: rectangles (px, relative to the canvas) covered by the result card, the play row and the edit bar.
// The view is fitted to the largest free rectangle around them and the picture is moved there with a view offset
// (same scale, picking still exact), so the stage fills the free space and is not hidden under the overlays.
// Cleared in test play.
// Applied once per request, and only while the orbit controls are active: starting test play (which removes
// the controls) must not pull the player back to the overview position.
export function DioramaCameraRig({ request, playing = false, avoid = [] }) {
  const { camera, controls, size, scene } = useThree();
  const applied = useRef(null);
  const touched = useRef(false);
  // a drag, wheel or pan on the orbit controls means the user chose their own view
  useEffect(() => {
    if (!controls?.addEventListener) return undefined;
    const mark = () => { touched.current = true; };
    controls.addEventListener('start', mark);
    return () => controls.removeEventListener('start', mark);
  }, [controls]);
  const avoidKey = JSON.stringify(avoid);
  // the stage's width / height on screen when fitted to the whole canvas (to choose the free rectangle)
  const aspect = useMemo(() => {
    if (!request?.bounds || !camera.isPerspectiveCamera || !size.width || !size.height) return 1.5;
    const cam = camera.clone();
    cam.clearViewOffset();
    cam.aspect = size.width / size.height;
    cam.updateProjectionMatrix();
    const view = fitView(request, cam);
    cam.position.set(...view.position); cam.up.set(0, 1, 0); cam.lookAt(...view.target); cam.updateMatrixWorld(true);
    const s = spread(stagePoints(request), cam);
    const a = ((s.x1 - s.x0) * size.width) / Math.max(1e-6, (s.y1 - s.y0) * size.height);
    return Number.isFinite(a) && a > 0 ? Math.min(4, Math.max(0.4, a)) : 1.5;
  }, [request, camera, size.width, size.height]);
  const rect = useMemo(() => {
    const boxes = JSON.parse(avoidKey);
    if (playing || !request || !boxes.length) return null;
    const r = largestFreeRect(size.width, size.height, boxes, aspect);
    // nothing worth using left: draw over the whole canvas as before
    return r && r.w * r.h >= 0.15 * size.width * size.height ? r : null;
  }, [playing, request, avoidKey, aspect, size.width, size.height]);
  const rectKey = rect ? `${rect.x},${rect.y},${rect.w},${rect.h}` : '';
  // The fit runs on a camera of the free rectangle's size (same pixels per unit as the canvas camera)
  const frame = useMemo(() => {
    if (!rectKey) return null;
    const [x, y, w, h0] = rectKey.split(',').map(Number);
    const h = h0 / (1 - FIT_LIFT);
    return { w, h, cx: x + w / 2, cy: y + h0 / 2 + (FIT_LIFT * h) / 2 };
  }, [rectKey]);
  useEffect(() => {
    if (!camera.isPerspectiveCamera) return undefined;
    if (frame) camera.setViewOffset(size.width, size.height, size.width / 2 - frame.cx, size.height / 2 - frame.cy, size.width, size.height);
    else camera.clearViewOffset();
    return () => camera.clearViewOffset();
  }, [camera, frame, size.width, size.height]);
  useEffect(() => {
    if (!request || playing || !controls?.target) return;
    const last = applied.current;
    if (last?.request === request) {
      // the canvas or the free space changed (panel opened or closed, card shown or closed): fit again, unless the user has moved the view since
      if (!request.bounds || (last.width === size.width && last.height === size.height && last.frame === frame)) return;
      if (touched.current) { applied.current = { ...last, width: size.width, height: size.height, frame }; return; }
    }
    touched.current = false;
    let fitCamera = camera;
    if (frame && camera.isPerspectiveCamera) {
      fitCamera = camera.clone();
      fitCamera.clearViewOffset();
      fitCamera.fov = (2 * Math.atan(Math.tan((camera.fov * Math.PI) / 360) * (frame.h / size.height)) * 180) / Math.PI;
      fitCamera.aspect = frame.w / frame.h;
      fitCamera.updateProjectionMatrix();
    }
    const view = request.bounds && camera.isPerspectiveCamera ? fitView(request, fitCamera, frame ? 0.95 : 0.92) : request;
    camera.position.set(...view.position);
    camera.up.set(0, 1, 0);
    controls.target.set(...view.target);
    camera.lookAt(...view.target);
    controls.update();
    applied.current = { request, view, width: size.width, height: size.height, frame };
  }, [request, playing, camera, controls, size.width, size.height, frame]);
  // for tools/diorama_ui_check.mjs: where the stage's corners are drawn now and the free rectangle (px, relative to the canvas)
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    window.__dioramaStageRect = () => {
      if (!request?.bounds) return null;
      camera.updateMatrixWorld(true);
      const s = spread(stagePoints(request), camera);
      const px = x => ((x + 1) / 2) * size.width, py = y => ((1 - y) / 2) * size.height;
      return { canvas: [size.width, size.height], stage: { x: Math.round(px(s.x0)), y: Math.round(py(s.y1)), w: Math.round(px(s.x1) - px(s.x0)), h: Math.round(py(s.y0) - py(s.y1)) }, free: rect && { x: Math.round(rect.x), y: Math.round(rect.y), w: Math.round(rect.w), h: Math.round(rect.h) } };
    };
    // (2026-11-28) for tools/texture_compare_capture.mjs: put the view at a given point looking at another, so before /
    // after pictures of a finish change are taken from exactly the same place
    // with no arguments: the stage bounds and the current view; groundAt(x, z): the highest surface under a point
    window.__dioramaLook = (position, target) => {
      if (!position) return { bounds: request?.bounds || null, position: camera.position.toArray(), target: controls?.target?.toArray() || null };
      // (2026-12-01, docs chapter 59) in test play there are no orbit controls: the camera itself is placed (the walker's
      // controller moves it only once the pointer is locked), for tmp/play59.mjs's ceiling pictures
      if (!controls?.target) { camera.position.set(...position); camera.lookAt(...target); camera.updateMatrixWorld(true); return 'camera'; }
      touched.current = true;
      camera.position.set(...position);
      controls.target.set(...target);
      camera.lookAt(...target);
      controls.update();
      return true;
    };
    window.__dioramaLook.groundAt = (x, z) => {
      const ray = new Raycaster(new Vector3(x, 200, z), new Vector3(0, -1, 0));
      const hit = ray.intersectObjects(scene.children, true).find(h => h.object.isMesh && h.object.visible && !h.object.material?.transparent);
      return hit ? hit.point.y : null;
    };
    // (2026-11-30, docs chapter 57) the distance from one point to the first drawn surface toward another (close-up
    // pictures of windows and moss pick the side of a wall that is not hidden)
    window.__dioramaLook.firstHit = (from, to) => {
      const a = new Vector3(...from), dir = new Vector3(...to).sub(a);
      const ray = new Raycaster(a, dir.clone().normalize(), 0, dir.length() + 1);
      const hit = ray.intersectObjects(scene.children, true).find(h => h.object.isMesh && h.object.visible);
      return hit ? hit.distance : null;
    };
    return () => { delete window.__dioramaStageRect; delete window.__dioramaLook; };
  }, [camera, controls, scene, request, size.width, size.height, rect]);
  return null;
}
