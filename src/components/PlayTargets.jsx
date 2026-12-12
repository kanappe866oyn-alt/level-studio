// (2026-12-12, docs chapter 76) practice targets during an FPS test play. A click while the view is locked shoots
// straight along the crosshair; the first thing the shot meets decides (a wall in front keeps the target safe).
// A hit target falls back. R puts every target up again at new random spots. No bots: the targets never move.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { placeTargets, TARGET } from '../diorama/targets.js';

const RANGE = 90;
const EMPTY = new Set();
const BODY = '#e8e2d6';
const RING = '#d2412f';

function Mannequin({ target, down }) {
  const ref = useRef();
  const fall = useRef(0);
  useFrame((_, delta) => {
    const goal = down ? 1 : 0;
    if (fall.current === goal || !ref.current) return;
    fall.current = goal ? Math.min(1, fall.current + delta * 5) : 0;
    ref.current.rotation.x = -fall.current * Math.PI * 0.48;
  });
  const h = TARGET.height;
  return (
    <group position={target.pos} rotation={[0, target.yaw, 0]}>
      {/* the stand stays; the body tips back from its feet */}
      <mesh position={[0, 0.03, 0]} receiveShadow><cylinderGeometry args={[0.32, 0.36, 0.06, 20]} /><meshStandardMaterial color="#5b5f66" /></mesh>
      <group ref={ref} userData={{ targetId: target.id }}>
        <mesh position={[-0.11, h * 0.25, 0]} castShadow><capsuleGeometry args={[0.075, h * 0.38, 4, 10]} /><meshStandardMaterial color={BODY} /></mesh>
        <mesh position={[0.11, h * 0.25, 0]} castShadow><capsuleGeometry args={[0.075, h * 0.38, 4, 10]} /><meshStandardMaterial color={BODY} /></mesh>
        <mesh position={[0, h * 0.62, 0]} castShadow><capsuleGeometry args={[0.2, h * 0.2, 4, 14]} /><meshStandardMaterial color={BODY} /></mesh>
        <mesh position={[-0.27, h * 0.6, 0]} rotation={[0, 0, 0.12]} castShadow><capsuleGeometry args={[0.06, h * 0.3, 4, 10]} /><meshStandardMaterial color={BODY} /></mesh>
        <mesh position={[0.27, h * 0.6, 0]} rotation={[0, 0, -0.12]} castShadow><capsuleGeometry args={[0.06, h * 0.3, 4, 10]} /><meshStandardMaterial color={BODY} /></mesh>
        <mesh position={[0, h * 0.9, 0]} castShadow><sphereGeometry args={[0.13, 18, 14]} /><meshStandardMaterial color={BODY} /></mesh>
        {/* a red ring on the chest, facing the start */}
        <mesh position={[0, h * 0.64, 0.205]}><ringGeometry args={[0.07, 0.12, 24]} /><meshStandardMaterial color={RING} side={THREE.DoubleSide} /></mesh>
        <mesh position={[0, h * 0.64, 0.206]}><circleGeometry args={[0.035, 16]} /><meshStandardMaterial color={RING} side={THREE.DoubleSide} /></mesh>
      </group>
    </group>
  );
}

export default function PlayTargets({ objects, start, seed = 1, onCount, onShot }) {
  const { camera, scene } = useThree();
  const [round, setRound] = useState(0);
  // which targets are down, kept with the set of targets they belong to (new targets start all standing)
  const [hits, setHits] = useState({ of: null, ids: new Set() });
  const targets = useMemo(() => (start ? placeTargets(objects, start, { seed, round }) : []), [objects, start, seed, round]);
  const ray = useMemo(() => new THREE.Raycaster(), []);
  const centre = useMemo(() => new THREE.Vector2(0, 0), []);

  const down = hits.of === targets ? hits.ids : EMPTY;
  useEffect(() => { onCount?.({ hit: down.size, total: targets.length }); }, [down, targets, onCount]);

  useEffect(() => {
    const fire = () => {
      ray.setFromCamera(centre, camera);
      ray.far = RANGE;
      const hits = ray.intersectObjects(scene.children, true);
      for (const h of hits) {
        if (!h.object.visible || h.object.material?.transparent && h.object.material.opacity < 0.5) continue;
        let o = h.object, id = null;
        while (o && !id) { id = o.userData?.targetId || null; o = o.parent; }
        if (id) setHits(prev => {
          const ids = prev.of === targets ? prev.ids : EMPTY;
          return ids.has(id) ? prev : { of: targets, ids: new Set(ids).add(id) };
        });
        onShot?.(id ? 'hit' : 'miss');
        return id ? 'hit' : 'miss';
      }
      onShot?.('miss');
      return 'miss';
    };
    const shoot = event => { if (event.button === 0 && document.pointerLockElement) fire(); };
    // for tools: the same shot as a click, without the mouse lock a test browser may not give
    if (window.levelStudioDev) window.levelStudioDev.shoot = fire;
    const key = event => { if (event.code === 'KeyR' && document.pointerLockElement) setRound(r => r + 1); };
    document.addEventListener('mousedown', shoot);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('mousedown', shoot);
      document.removeEventListener('keydown', key);
      if (window.levelStudioDev?.shoot === fire) delete window.levelStudioDev.shoot;
    };
  }, [camera, scene, ray, centre, onShot, targets]);

  // for tools: where the targets stand and which are down
  useEffect(() => {
    if (!window.levelStudioDev) return undefined;
    window.levelStudioDev.targets = { list: targets, down: [...down] };
    return () => { if (window.levelStudioDev) delete window.levelStudioDev.targets; };
  }, [targets, down]);

  return <>{targets.map(t => <Mannequin key={`${round}:${t.id}`} target={t} down={down.has(t.id)} />)}</>;
}
