// One diorama piece in the editor: merged meshes, animated mechanisms, selection outline and move/rotate gizmo.
import React, { useMemo, useRef, useEffect, useState, Suspense } from 'react';
import { useFrame } from '@react-three/fiber';
import { TransformControls, useGLTF } from '@react-three/drei';
import DIMENSIONS from '../data/model_dimensions.json' with { type: 'json' };
import { publicAssetUrl } from '../core/publicAssetUrl.js';
import * as THREE from 'three';
import { mergeParts, materialFor, animState, playClock, castsShadow } from '../diorama/render/geometry.js';
import { MODEL_LOOK, contactShadows, matchedMaterial } from '../diorama/render/modelFinish.js';
import { treeLook, snowMaterial, trimLowBranches, TREE_FIT, leafMaterial, toyBarkMaterial, finishModelMaterial } from '../diorama/render/vegetation.js';
import { foliageSwaps } from '../diorama/render/foliage.js';
import { ROOM_LIGHT_KEY } from '../diorama/render/details.js';

function useMergedPiece(diorama, boost, swapped, hide) {
  return useMemo(() => {
    // kit shapes that a loaded GLB model stands in for are left out; (ch.59) and the bushes / giant tree a model is drawn for
    let parts = swapped ? (diorama.parts || []).filter(p => p.sw === undefined) : (diorama.parts || []);
    if (hide?.size) parts = parts.filter(p => !hide.has((diorama.parts || []).indexOf(p)));
    const anims = diorama.anims || [];
    const still = parts.filter(p => p.a === undefined || !anims[p.a]);
    const staticMeshes = mergeParts(still);
    const animated = anims.map((anim, index) => {
      const own = parts.filter(p => p.a === index);
      if (!own.length) return null;
      // pivot frame: centre and the yaw the mechanism was built with
      const pivot = new THREE.Matrix4().compose(
        new THREE.Vector3(...(anim.center || [0, 0, 0])),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(0, anim.ry || 0, 0)),
        new THREE.Vector3(1, 1, 1));
      const inverse = pivot.clone().invert();
      return { index, anim, meshes: mergeParts(own, inverse), center: anim.center || [0, 0, 0], ry: anim.ry || 0 };
    }).filter(Boolean);
    return { staticMeshes, animated, boost };
  }, [diorama, boost, swapped, hide]);
}

function AnimatedGroup({ group, ownerId }) {
  const outer = useRef();
  const inner = useRef();
  const { anim } = group;
  useFrame(({ clock }) => {
    if (!inner.current) return;
    const t = clock.elapsedTime;
    const s = animState(anim.type==='collapse'?{...anim,contactId:`${ownerId}|${anim.contactId}`}:anim, t);
    inner.current.rotation.set(0, 0, 0);
    inner.current.position.set(0, 0, 0);
    inner.current.scale.set(1, 1, 1);
    inner.current.visible = true;
    if (anim.type === 'spin') {
      if (anim.axis === 'z') inner.current.rotation.z = s.angle; else if (anim.axis === 'x') inner.current.rotation.x = s.angle; else inner.current.rotation.y = s.angle;
    } else if (anim.type === 'swing') {
      if (anim.axis === 'z') inner.current.rotation.z = s.angle; else inner.current.rotation.x = s.angle;
    } else if (anim.type === 'rise') {
      // rising lava / water only exists during test play
      inner.current.visible = playClock.start !== null;
      inner.current.position.y = s.dy;
    } else if (anim.type === 'lift' || anim.type === 'collapse') {
      inner.current.position.y = s.dy;
    } else if (anim.type === 'flow') {
      // (2026-12-09, docs chapter 68) keys, doors, switches and bridges of the flow of play (flowPlay.js)
      inner.current.visible = !!s.visible;
      inner.current.position.y = s.dy || 0;
      if (s.angle !== undefined) inner.current.rotation.y = s.angle;
    } else if (anim.type === 'blink') {
      inner.current.visible = s.scale > 0.03;
      inner.current.scale.set(1, 1, s.scale);
    } else if ((anim.type === 'slide' || anim.type === 'scroll') && anim.dir) {
      // dir is in piece space; the outer group carries the yaw, so convert back to the pivot's local axes
      const c = Math.cos(group.ry), sn = Math.sin(group.ry);
      const lx = anim.dir[0] * c - anim.dir[2] * sn, lz = anim.dir[0] * sn + anim.dir[2] * c;
      inner.current.position.set(lx * s.offset, 0, lz * s.offset);
    }
  });
  return (
    <group ref={outer} position={group.center} rotation={[0, group.ry, 0]}>
      <group ref={inner}>
        {group.meshes.map(m => <mesh key={m.key} geometry={m.geometry} material={materialFor(m.key, 1)} castShadow={castsShadow(m.key)} receiveShadow />)}
      </group>
    </group>
  );
}

function MarkerDisc({ obj, selected }) {
  const ref = useRef();
  const color = obj.role === 'spawn' ? '#3fd6ff' : obj.role === 'goal' ? '#ffd23f' : '#7fa8ff';
  useFrame(({ clock }) => { if (ref.current) ref.current.material.opacity = 0.45 + 0.25 * Math.sin(clock.elapsedTime * 2.4); });
  return (
    <group>
      <mesh ref={ref} rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.07, 0]}>
        <ringGeometry args={[0.55, 0.85, 32]} />
        <meshBasicMaterial color={selected ? '#ffff66' : color} transparent opacity={0.6} depthWrite={false} />
      </mesh>
    </group>
  );
}

// GLB stand-ins (trees, stalls...): one InstancedMesh per sub-mesh of each model, placed with its base on
// the ground at the recorded spot and scaled to the recorded height. Colliders stay the kit's boxes.
// (2026-12-02, docs chapter 60 stage 4) a person's own model travels in the stage as a data: URL (diorama/userModels.js)
const ownModel = path => /^(data|blob):/.test(path || '');
const modelUrl = path => (ownModel(path) ? path : publicAssetUrl(`/${path}.glb`));
// the size of a model not in the measured table (an own model): its box as loaded
function measuredDims(scene) {
  const box = new THREE.Box3().setFromObject(scene);
  if (box.isEmpty()) return null;
  const size = box.getSize(new THREE.Vector3()), center = box.getCenter(new THREE.Vector3());
  return { size: [size.x, size.y, size.z], center: [center.x, center.y, center.z], minY: box.min.y };
}
function PieceModels({ models: recorded, onReady, toy = false }) {
  // (2026-11-30, docs chapter 57) the trees are drawn as textured MegaKit trees, fitted to their colliders
  // (render/vegetation.js); other models as recorded. (ch.58) a piece of a toy or candy world keeps its colour-only trees
  // (or option B, toy-coloured textured trees)
  // (2026-12-09, docs chapter 67) a shelf tree is as tall as the tree it stands for is drawn (the textured trees grow a
  // little past their recorded height)
  const models = useMemo(() => recorded.map(m => { if (m.shelf?.tag === 'tree' && m.shelf.was) { const l = treeLook(m.shelf.was, { toy }); const g = l.h / Math.max(0.01, m.shelf.was.h); return g > 1 ? { ...m, h: m.h * g } : m; } if (m.bush || m.giant || m.user || ownModel(m.path)) return m; const l = treeLook(m, { toy }); return { ...m, path: l.path, h: l.h, ry: l.ry, sxz: l.sxz, tint: l.tint, snow: l.snow, fit: l.fit }; }), [recorded, toy]);
  const paths = useMemo(() => [...new Set(models.map(m => m.path))], [models]);
  const gltfs = useGLTF(paths.map(modelUrl));
  const meshes = useMemo(() => {
    const out = [];
    const place = new THREE.Matrix4(), tmp = new THREE.Matrix4();
    paths.forEach((path, i) => {
      const scene = gltfs[i].scene;
      scene.updateMatrixWorld(true);
      const dims = DIMENSIONS[`/${path}.glb`] || (ownModel(path) ? measuredDims(scene) : undefined);
      const subs = [];
      scene.traverse(o => { if (o.isMesh) subs.push(o); });
      const list = models.filter(m => m.path === path);
      const snow = list.some(m => m.snow), tinted = list.some(m => m.tint);
      // (2026-11-29, docs chapter 56) options for how the models meet the finished ground (render/modelFinish.js)
      if (MODEL_LOOK.v >= 1) { const s = contactShadows(list, dims); if (s) out.push(s); }
      for (const sub of subs) {
        let geo = sub.geometry, mat = sub.material;
        // (2026-12-01, docs chapter 58) a pine's low branches are cut so its bark stays inside the collider
        if (list.some(m => m.fit) && !Array.isArray(mat) && !/lea|pine/i.test(mat?.name || '')) geo = trimLowBranches(geo, sub.matrixWorld, dims?.minY || 0, dims?.size?.[1] || 1, TREE_FIT[path]);
        if (MODEL_LOOK.v === 2) {
          geo = sub.geometry.clone();
          geo.setAttribute('aBaseY', new THREE.InstancedBufferAttribute(Float32Array.from(list.map(m => m.p[1])), 1));
          mat = Array.isArray(mat) ? mat.map(matchedMaterial) : matchedMaterial(mat);
        }
        const leafy = /lea|pine/i.test(Array.isArray(mat) ? '' : mat?.name || ''), fitted = list.some(m => m.fit), bare = !!TREE_FIT[path]?.bare;
        // (2026-12-01, docs chapter 58) textured trees: lighter leaves, toy colours in a toy world (option B); colour-only
        // tree models: the bark and leaf finish; a bare (dead) tree's snow lies on its branches
        // (ch.59) the MegaKit bush's leaves get the same lift as the textured trees'
        if ((fitted || list.some(m => m.bush)) && leafy) mat = leafMaterial(mat, toy);
        else if (fitted && toy) mat = toyBarkMaterial(mat);
        else if (!fitted && !toy && /^tree\//.test(path)) mat = finishModelMaterial(mat, path);
        if (snow && (leafy || bare)) mat = snowMaterial(mat);
        const inst = new THREE.InstancedMesh(geo, mat, list.length);
        list.forEach((m, j) => {
          // (ch.59) the giant tree's leaves spread wider than its branches (m.leafSpread)
          const k = m.h / Math.max(0.01, dims?.size?.[1] || 1), kx = k * (m.sxz || 1) * (leafy && m.leafSpread ? m.leafSpread : 1);
          place.compose(new THREE.Vector3(...m.p), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, m.ry || 0, 0)), new THREE.Vector3(kx, k, kx));
          // a tree's own trunk axis (not its bounding box centre) stands on the recorded spot
          tmp.makeTranslation(m.fit ? 0 : -(dims?.center?.[0] || 0), -(dims?.minY || 0), m.fit ? 0 : -(dims?.center?.[2] || 0));
          inst.setMatrixAt(j, place.clone().multiply(tmp).multiply(sub.matrixWorld));
          if (tinted) inst.setColorAt(j, new THREE.Color(...(m.tint || [1, 1, 1])));
        });
        inst.castShadow = true; inst.receiveShadow = true;
        inst.computeBoundingSphere();
        out.push(inst);
      }
    });
    return out;
  }, [gltfs, paths, models, toy]);
  useEffect(() => { onReady(true); return () => onReady(false); }, [onReady]);
  useEffect(() => () => meshes.forEach(m => m.dispose()), [meshes]);
  return meshes.map((m, i) => <primitive key={i} object={m} />);
}

class ModelBoundary extends React.Component {
  constructor(props) { super(props); this.state = { failed: false }; }
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { this.props.onReady(false); }
  render() { return this.state.failed ? null : this.props.children; }
}

function DioramaObject({ obj, transformType, selectedIds, onSelect, onTransformEnd, setOrbitEnabled, hoverEnabled = true, lampBoost = 1, hideRoomLights = false }) {
  const groupRef = useRef();
  const isSelected = selectedIds.includes(obj.id);
  const isActive = selectedIds[selectedIds.length - 1] === obj.id;
  const isMarker = obj.diorama?.kind === 'marker';
  // (2026-12-01, docs chapter 59) bushes drawn as the MegaKit bush, the giant tree as a big MegaKit tree (render/foliage.js)
  const swaps = useMemo(() => (isMarker || obj.diorama?.userLook ? null : foliageSwaps(obj.diorama?.parts || [])), [obj.diorama, isMarker]);
  const models = useMemo(() => { const own = obj.diorama?.models || []; return swaps?.models.length ? [...own, ...swaps.models] : (own.length ? own : null); }, [obj.diorama, swaps]);
  // (ch.58) a piece of a toy or candy world (its parts wear the toy / candy finish)
  const toyPiece = useMemo(() => (obj.diorama?.parts || []).some(p => p.tx === 'toy' || p.tx === 'candy'), [obj.diorama]);
  const [swapped, setSwapped] = useState(false);
  const merged = useMergedPiece(isMarker ? { parts: [] } : obj.diorama, lampBoost, swapped && !!obj.diorama?.models?.length, swaps?.hide);
  useEffect(() => () => {
    for (const m of merged.staticMeshes) m.geometry.dispose();
    for (const g of merged.animated) for (const m of g.meshes) m.geometry.dispose();
  }, [merged]);
  const outline = useMemo(() => {
    const g = new THREE.EdgesGeometry(new THREE.BoxGeometry(obj.size[0] + 0.2, obj.size[1] + 0.2, obj.size[2] + 0.2));
    return g;
  }, [obj.size]);
  useEffect(() => () => outline.dispose(), [outline]);

  const handlers = {
    onClick: e => {
      if (e.delta > 2 || window.isDraggingGizmo) return;
      e.stopPropagation();
      // (2026-12-07, docs chapter 63) where on the piece it was clicked and which way the view looks ("ここ", "奥へ")
      const look = e.camera?.getWorldDirection ? e.camera.getWorldDirection(new THREE.Vector3()) : null;
      onSelect(obj.id, e.shiftKey, { point: e.point ? [e.point.x, e.point.y, e.point.z] : null, forward: look ? [look.x, look.z] : null });
    },
    onPointerOver: hoverEnabled ? e => { if (window.isDraggingGizmo) return; e.stopPropagation(); document.body.style.cursor = 'pointer'; } : undefined,
    onPointerOut: hoverEnabled ? e => { e.stopPropagation(); document.body.style.cursor = 'auto'; } : undefined,
  };

  return (
    <group>
      <group ref={groupRef} position={obj.pos} rotation={[0, obj.rot?.[1] || 0, 0]} name={`[diorama]_${obj.name}`} userData={obj.diorama?.floor !== undefined || obj.diorama?.roof ? { storey: obj.diorama?.floor, roof: !!obj.diorama?.roof, ...(obj.diorama?.deck ? { deck: true } : {}) } : undefined} {...handlers}>
        {isMarker ? <MarkerDisc obj={obj} selected={isSelected} /> : null}
        {merged.staticMeshes.map(m => (
          <mesh key={m.key} geometry={m.geometry} material={materialFor(m.key, lampBoost)} castShadow={castsShadow(m.key)} receiveShadow
            visible={!(hideRoomLights && ROOM_LIGHT_KEY(m.key))} userData={ROOM_LIGHT_KEY(m.key) ? { roomLight: true } : undefined} />
        ))}
        {merged.animated.map(g => <AnimatedGroup key={g.index} group={g} ownerId={obj.id} />)}
        {models?.length > 0 && <ModelBoundary onReady={setSwapped}><Suspense fallback={null}><PieceModels models={models} onReady={setSwapped} toy={toyPiece} /></Suspense></ModelBoundary>}
        {isSelected && (
          <lineSegments geometry={outline} raycast={() => null}>
            <lineBasicMaterial color="#ffe14d" depthTest={false} transparent opacity={0.9} />
          </lineSegments>
        )}
      </group>
      {isActive && (
        <TransformControls
          object={groupRef}
          mode={transformType === 'scale' ? 'translate' : transformType}
          showX={transformType !== 'rotate'}
          showZ={transformType !== 'rotate'}
          translationSnap={0.5}
          rotationSnap={Math.PI / 8}
          onMouseDown={() => { setOrbitEnabled(false); window.isDraggingGizmo = true; }}
          onMouseUp={() => {
            setOrbitEnabled(true);
            setTimeout(() => { window.isDraggingGizmo = false; }, 100);
            if (!groupRef.current) return;
            const p = groupRef.current.position, r = groupRef.current.rotation;
            groupRef.current.scale.set(1, 1, 1);
            onTransformEnd(obj.id, {
              pos: [+p.x.toFixed(2), +p.y.toFixed(2), +p.z.toFixed(2)],
              rot: [0, +r.y.toFixed(3), 0],
              size: obj.size,
            });
          }}
        />
      )}
    </group>
  );
}

function areEqual(prev, next) {
  return prev.obj === next.obj && prev.transformType === next.transformType && prev.hoverEnabled === next.hoverEnabled && prev.lampBoost === next.lampBoost && prev.hideRoomLights === next.hideRoomLights &&
    prev.selectedIds.includes(prev.obj.id) === next.selectedIds.includes(next.obj.id) &&
    (prev.selectedIds[prev.selectedIds.length - 1] === prev.obj.id) === (next.selectedIds[next.selectedIds.length - 1] === next.obj.id);
}

export default React.memo(DioramaObject, areEqual);
