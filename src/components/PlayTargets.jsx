// (2026-12-12, docs chapter 76) practice targets during an FPS test play. A click while the view is locked shoots
// straight along the crosshair; the first thing the shot meets decides (a wall in front keeps the target safe).
// A hit target falls back. R puts every target up again at new random spots. No bots: the targets never move.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { placeTargets, TARGET } from '../diorama/targets.js';
import { createShotQuery } from './targetShot.js';
import { createTargetAudio } from './targetAudio.js';
import PracticeGun from './PracticeGun.jsx';

const EMPTY = new Set();
const BODY = '#e8e2d6';
const RING = '#d2412f';

function Mannequin({ target, down, flashes }) {
  const ref = useRef();
  const fall = useRef(0);
  const flashing = useRef(false);
  useFrame((_, delta) => {
    if (ref.current) {
      const age = performance.now() - (flashes.current.get(target.id) ?? -Infinity);
      if (age < 220 || flashing.current) ref.current.traverse(o => { if (o.isMesh) { o.material.emissive.set('#ffbd51'); o.material.emissiveIntensity = age < 220 ? 2.2 * (1 - age / 220) : 0; } });
      flashing.current = age < 220;
    }
    const goal = down ? 1 : 0;
    if (fall.current === goal || !ref.current) return;
    fall.current = goal ? Math.min(1, fall.current + delta * 5) : 0;
    ref.current.rotation.x = -fall.current * Math.PI * 0.48;
  });
  const h = TARGET.height;
  return (
    <group position={target.pos} rotation={[0, target.yaw, 0]} userData={{ practiceOnly: true }}>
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

// Fixed-size pool: rapid firing cannot accumulate marks, geometry or timers.
function ShotEffects({ effects }) {
  const groups = useRef([]);
  useFrame(() => {
    const now = performance.now();
    groups.current.forEach((group, i) => {
      const e = effects.current.slots[i];
      if (!group) return;
      const age = e ? (now - e.at) / 1000 : Infinity;
      group.visible = age < (e?.kind === 'hit' ? 0.28 : 2.4);
      if (!group.visible) return;
      group.position.copy(e.point);
      group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), e.normal);
      const scale = e.kind === 'hit' ? Math.max(0.8, Math.min(5, e.distance * 0.035)) : 1;
      group.scale.setScalar(scale);
      group.children[0].visible = e.kind === 'miss';
      group.children[0].material.opacity = Math.min(0.85, (2.4 - age) * 1.4);
      group.children.slice(1).forEach((spark, j) => {
        spark.visible = age < 0.28;
        const angle = j * Math.PI / 3;
        const spread = 0.035 + age * 0.9;
        spark.position.set(Math.cos(angle) * spread, Math.sin(angle) * spread, age * 0.25);
        spark.material.opacity = Math.max(0, 1 - age / 0.28);
      });
    });
  });
  return <group userData={{ practiceOnly: true }}>{Array.from({ length: 16 }, (_, i) => <group key={i} ref={o => { groups.current[i] = o; }} visible={false}>
    <mesh><ringGeometry args={[0.018, 0.06, 12]} /><meshBasicMaterial color="#352c22" transparent depthWrite={false} polygonOffset polygonOffsetFactor={-2} side={THREE.DoubleSide} /></mesh>
    {Array.from({ length: 6 }, (_, j) => <mesh key={j} rotation={[0, 0, j * Math.PI / 3]}><boxGeometry args={[0.015, 0.09, 0.015]} /><meshBasicMaterial color={j % 2 ? '#ffb340' : '#fff4c2'} toneMapped={false} transparent depthWrite={false} /></mesh>)}
  </group>)}</group>;
}

export default function PlayTargets({ objects, start, seed = 1, onCount, onShot, sound = true, postprocessed = false }) {
  const { camera, scene } = useThree();
  const [round, setRound] = useState(0);
  // which targets are down, kept with the set of targets they belong to (new targets start all standing)
  const [hits, setHits] = useState({ of: null, ids: new Set() });
  const targets = useMemo(() => (start ? placeTargets(objects, start, { seed, round }) : []), [objects, start, seed, round]);
  const direction = useMemo(() => new THREE.Vector3(), []);
  const fired = useRef(-Infinity);
  const flashes = useRef(new Map());
  const effects = useRef({ slots: [], next: 0 });
  const queryRef = useRef(null);
  useFrame(() => { queryRef.current?.prepare(); });
  const soundOn = useRef(sound);
  useEffect(() => { soundOn.current = sound; }, [sound]);

  const down = hits.of === targets ? hits.ids : EMPTY;
  useEffect(() => { onCount?.({ hit: down.size, total: targets.length }); }, [down, targets, onCount]);

  useEffect(() => {
    const query = createShotQuery(scene, targets);
    queryRef.current = query;
    const audio = createTargetAudio();
    const fallen = new Set();
    flashes.current.clear();
    effects.current.slots = [];
    const fire = () => {
      const began = performance.now();
      camera.getWorldDirection(direction);
      const result = query.shoot(camera.position, direction, fallen);
      fired.current = performance.now();
      if (result.kind === 'hit') {
        fallen.add(result.id);
        flashes.current.set(result.id, fired.current);
        setHits({ of: targets, ids: new Set(fallen) });
      }
      if (result.point) {
        const normal = result.normal || direction.clone().negate();
        const pool = effects.current;
        pool.slots[pool.next++ % 16] = { ...result, point: result.point.clone().addScaledVector(normal, 0.012), normal, at: fired.current };
      }
      if (soundOn.current) audio.play(result.kind === 'hit');
      onShot?.(result.kind);
      if (window.levelStudioDev) window.levelStudioDev.lastShot = { ...result, ms: performance.now() - began };
      return result.kind;
    };
    const shoot = event => { if (event.button === 0 && document.pointerLockElement) fire(); };
    // for tools: the same shot as a click, without the mouse lock a test browser may not give
    if (window.levelStudioDev) window.levelStudioDev.shoot = fire;
    const key = event => { if (event.code === 'KeyR' && document.pointerLockElement) setRound(r => r + 1); };
    document.addEventListener('mousedown', shoot);
    document.addEventListener('keydown', key);
    return () => {
      query.dispose();
      if (queryRef.current === query) queryRef.current = null;
      audio.dispose();
      document.removeEventListener('mousedown', shoot);
      document.removeEventListener('keydown', key);
      if (window.levelStudioDev?.shoot === fire) delete window.levelStudioDev.shoot;
      if (window.levelStudioDev) delete window.levelStudioDev.lastShot;
    };
  }, [camera, scene, direction, onShot, targets]);

  // for tools: where the targets stand and which are down
  useEffect(() => {
    if (!window.levelStudioDev) return undefined;
    window.levelStudioDev.targets = { list: targets, down: [...down] };
    return () => { if (window.levelStudioDev) delete window.levelStudioDev.targets; };
  }, [targets, down]);

  return <>{targets.map(t => <Mannequin key={`${round}:${t.id}`} target={t} down={down.has(t.id)} flashes={flashes} />)}
    <ShotEffects effects={effects} />
    <PracticeGun fired={fired} postprocessed={postprocessed} />
  </>;
}
