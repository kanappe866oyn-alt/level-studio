// (2026-11-30, docs chapter 57) The ground cover of the stage on screen (render/groundCover.js): grass tufts, flowers,
// clover, ferns and mushrooms (light MegaKit copies, CC0) and small stones, one InstancedMesh per model part. Drawing
// only: no collider, not clickable, nothing saved. A GLB copy includes it only when asked (ch.58, App.jsx glbCover). Off with ?finish=ch56 / ?cover=0.
import React, { useMemo, useEffect, useState } from 'react';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import DIMENSIONS from '../data/model_dimensions.json' with { type: 'json' };
import { publicAssetUrl } from '../core/publicAssetUrl.js';
import { coverPoints, COVER_ON, FADE_NEAR, FADE_FAR } from '../diorama/render/groundCover.js';
import { groundWear } from '../diorama/render/groundWear.js';
import { baseGeometry, natureFamily } from '../diorama/render/geometry.js';

const noRay = () => null;
// (ch.57) the cover shrinks away between FADE_NEAR and FADE_FAR metres from the camera (render/groundCover.js)
const fadeCache = new Map();
function fading(material) {
  if (Array.isArray(material)) return material.map(fading);
  if (fadeCache.has(material)) return fadeCache.get(material);
  const mat = material.clone();
  mat.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
#ifdef USE_INSTANCING
  { vec3 origin = ( modelMatrix * instanceMatrix * vec4( 0.0, 0.0, 0.0, 1.0 ) ).xyz;
    transformed *= 1.0 - smoothstep( ${FADE_NEAR.toFixed(1)}, ${FADE_FAR.toFixed(1)}, distance( origin, cameraPosition ) ); }
#endif`);
  };
  mat.customProgramCacheKey = () => `diorama-cover-fade-${material.type}`;
  fadeCache.set(material, mat);
  return mat;
}

function CoverMeshes({ points }) {
  const paths = useMemo(() => [...new Set(points.filter(p => p.path !== 'pebble').map(p => p.path))], [points]);
  const gltfs = useGLTF(paths.map(p => publicAssetUrl(`/${p}.glb`)));
  const meshes = useMemo(() => {
    const out = [];
    const m4 = new THREE.Matrix4(), tmp = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3();
    paths.forEach((path, i) => {
      const dims = DIMENSIONS[`/${path}.glb`];
      const list = points.filter(p => p.path === path);
      const scene = gltfs[i].scene;
      scene.updateMatrixWorld(true);
      scene.traverse(sub => {
        if (!sub.isMesh) return;
        const inst = new THREE.InstancedMesh(sub.geometry, fading(sub.material), list.length);
        list.forEach((p, j) => {
          const k = p.h / Math.max(0.01, dims?.size?.[1] || 1);
          m4.compose(v.set(...p.p), q.setFromEuler(e.set(0, p.ry, 0)), sc.set(k, k, k));
          tmp.makeTranslation(-(dims?.center?.[0] || 0), -(dims?.minY || 0), -(dims?.center?.[2] || 0));
          inst.setMatrixAt(j, m4.clone().multiply(tmp).multiply(sub.matrixWorld));
          inst.setColorAt(j, new THREE.Color(p.tint, p.tint, p.tint * 0.95));
        });
        inst.castShadow = false; inst.receiveShadow = true; inst.raycast = noRay; inst.userData.groundCover = true;
        inst.computeBoundingSphere();
        out.push(inst);
      });
    });
    // small stones: the kit's rock shape with the rock finish
    const stones = points.filter(p => p.path === 'pebble');
    if (stones.length) {
      const part = { g: 'rock', p: [0, 0, 0], s: [1, 1, 1], c: '#8d877c', m: 'rock', tx: 'rock' };
      const geo = baseGeometry(part).clone();
      const n = geo.attributes.position.count;
      geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3));
      const uv = new Float32Array(n * 2);
      for (let i = 0; i < n; i++) { uv[i * 2] = geo.attributes.position.getX(i) + geo.attributes.position.getY(i) * 0.5; uv[i * 2 + 1] = geo.attributes.position.getZ(i); }
      geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      const mat = new THREE.MeshStandardMaterial({ color: part.c, roughness: 0.95, flatShading: true });
      const inst = new THREE.InstancedMesh(geo, fading(mat), stones.length);
      stones.forEach((p, j) => {
        m4.compose(v.set(p.p[0], p.p[1] + p.h * 0.25, p.p[2]), q.setFromEuler(e.set(0, p.ry, 0)), sc.set(p.h * 1.6, p.h, p.h * 1.25));
        inst.setMatrixAt(j, m4);
        inst.setColorAt(j, new THREE.Color(p.tint, p.tint, p.tint));
      });
      inst.castShadow = false; inst.receiveShadow = true; inst.raycast = noRay; inst.userData.groundCover = true;
      inst.computeBoundingSphere();
      out.push(inst);
    }
    return out;
  }, [gltfs, paths, points]);
  useEffect(() => () => meshes.forEach(m => m.dispose()), [meshes]);
  return meshes.map((m, i) => <primitive key={i} object={m} />);
}

export default function GroundCover({ objects, jungle = false }) {
  // (2026-12-01, docs chapter 58) worked out and drawn only after the stage's first frames are on screen (its models,
  // pictures and shaders then load while the stage is already visible)
  const [ready, setReady] = useState(null);
  useEffect(() => {
    let a = 0, b = 0;
    const t = setTimeout(() => { a = requestAnimationFrame(() => { b = requestAnimationFrame(() => setReady(objects)); }); }, 150);
    return () => { clearTimeout(t); cancelAnimationFrame(a); cancelAnimationFrame(b); };
  }, [objects]);
  const points = useMemo(() => {
    if (!COVER_ON || !ready) return [];
    const objects = ready;
    const isPaved = p => { const f = natureFamily(p)?.id; return f === 'paving' || f === 'stone'; };
    const dio = (objects || []).filter(o => o.role === 'diorama' || o.diorama?.kind === 'marker' || ['spawn', 'goal', 'checkpoint', 'objective', 'exit'].includes(o.role));
    const wear = groundWear(dio.filter(o => o.role === 'diorama'), { isPaved });
    return coverPoints(dio, { wear, jungle });
  }, [ready, jungle]);
  if (!points.length) return null;
  return <React.Suspense fallback={null}><CoverMeshes points={points} /></React.Suspense>;
}
