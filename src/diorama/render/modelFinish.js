// (2026-11-29, docs chapter 56, stage 3) How the placed GLB models (trees, benches, stalls) meet the finished ground.
// The models keep their own flat colours; on photo ground they can look pasted on. Options, shown with ?models=N for
// the comparison pictures; the user chose 1 after seeing them (2026-11-29):
//   0  as they come (also with ?finish=old / ?finish=ch55, the looks before)
//   1  a soft contact shadow on the ground under each model (default)
//   2  1, plus the models' colours matched to the stage (a little less saturated), a light grain in world space and a
//      darker foot (the first 0.6 m above the ground), the way the kit's own parts are darkened at the foot
// Only drawing: the colliders stay the kit's boxes, nothing is saved in the stage.
import * as THREE from 'three';

const search = typeof location !== 'undefined' ? location.search : '';
const before = /[?&]finish=(old|ch55)\b/.test(search);
export const MODEL_LOOK = { v: Number(search.match(/[?&]models=([012])\b/)?.[1] ?? (before ? 0 : 1)) };

let shadowTex;
// a radial falloff, dark in the middle (alpha 0.5) to clear at the rim
export function contactShadowTexture() {
  if (shadowTex !== undefined) return shadowTex;
  if (typeof document === 'undefined') return (shadowTex = null);
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(0,0,0,0.5)'); grad.addColorStop(0.55, 'rgba(0,0,0,0.3)'); grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
  shadowTex = new THREE.CanvasTexture(c);
  shadowTex.colorSpace = THREE.SRGBColorSpace;
  return shadowTex;
}

// one instanced flat disc per model, radius from the model's footprint (dims.size x/z times its scale)
export function contactShadows(list, dims) {
  const tex = contactShadowTexture();
  if (!tex || !list.length) return null;
  const geo = new THREE.PlaneGeometry(1, 1);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  mat.toneMapped = false;
  const inst = new THREE.InstancedMesh(geo, mat, list.length);
  const m4 = new THREE.Matrix4();
  list.forEach((m, j) => {
    const k = m.h / Math.max(0.01, dims?.size?.[1] || 1);
    const r = Math.max(0.6, Math.min(4, Math.max(dims?.size?.[0] || 1, dims?.size?.[2] || 1) * k * 0.62));
    m4.compose(new THREE.Vector3(m.p[0], m.p[1] + 0.03, m.p[2]), new THREE.Quaternion(), new THREE.Vector3(r * 2, 1, r * 2));
    inst.setMatrixAt(j, m4);
  });
  inst.castShadow = false; inst.receiveShadow = false;
  inst.renderOrder = 1;
  inst.computeBoundingSphere();
  return inst;
}

const matCache = new Map();
// a copy of a model material with the stage match (option 2); aBaseY (an instance attribute) is each model's ground
export function matchedMaterial(material) {
  if (matCache.has(material)) return matCache.get(material);
  const mat = material.clone();
  mat.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aBaseY; varying vec3 vMfPos; varying float vMfBase;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n{ vec4 wp = vec4( transformed, 1.0 );\n#ifdef USE_INSTANCING\n wp = instanceMatrix * wp;\n#endif\n vMfPos = ( modelMatrix * wp ).xyz; vMfBase = aBaseY; }');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vMfPos; varying float vMfBase;
float mfHash( vec3 p ) { return fract( sin( dot( p, vec3( 12.9898, 78.233, 37.719 ) ) ) * 43758.5453 ); }
float mfNoise( vec3 p ) { vec3 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( mix( mfHash( i ), mfHash( i + vec3( 1, 0, 0 ) ), f.x ), mix( mfHash( i + vec3( 0, 1, 0 ) ), mfHash( i + vec3( 1, 1, 0 ) ), f.x ), f.y ),
    mix( mix( mfHash( i + vec3( 0, 0, 1 ) ), mfHash( i + vec3( 1, 0, 1 ) ), f.x ), mix( mfHash( i + vec3( 0, 1, 1 ) ), mfHash( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z ); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
  float mfL = dot( diffuseColor.rgb, vec3( 0.2126, 0.7152, 0.0722 ) );
  diffuseColor.rgb = mix( vec3( mfL ), diffuseColor.rgb, 0.82 );
  diffuseColor.rgb *= 0.9 + 0.14 * mfNoise( vMfPos * 6.0 ) + 0.06 * mfNoise( vMfPos * 1.3 );
  diffuseColor.rgb *= mix( 0.72, 1.0, smoothstep( 0.0, 0.6, vMfPos.y - vMfBase ) );`);
  };
  mat.customProgramCacheKey = () => 'diorama-model-match-1';
  matCache.set(material, mat);
  return mat;
}
