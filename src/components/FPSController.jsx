import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { PointerLockControls } from '@react-three/drei';
import * as THREE from 'three';
import { PLAYER_EYE_HEIGHT } from '../core/worldScale';
import { createSpatialWorld, WALKING } from '../core/spatialGeometry';
import { advanceWalker, waterMotion, SWIMMING, swimmingForMode } from '../core/walkingPhysics';
import { createJumpTiming } from '../core/jumpTiming.js';
import { createPlayProgress } from '../core/playProgress';
import { resolvePlayStart } from '../core/playStart';
import { createDioramaDynamics } from '../diorama/dynamics.js';
import { RIDE, vehicleSpots, rideWorld } from '../diorama/vehicles.js';
import { createFlowPlay } from '../diorama/flowPlay.js';
import { createFallSequence, createWaterViewState, liquidType, fallNotice } from '../core/water.js';
import WaterExperience from './WaterExperience.jsx';
import { createWaterAudio } from './waterAudio.js';

const JUMP_VELOCITY = 9.2;

export default function FPSController({ objects, mode = 'free', startPos, startLookAt, onLock, onUnlock, onProgress }) {
  const { camera, gl, clock } = useThree();
  const controlsRef = useRef();
  const world = useMemo(() => createSpatialWorld(objects, {swimming:swimmingForMode(mode)}), [objects, mode]);
  const dynamics = useMemo(() => createDioramaDynamics(objects), [objects]);
  // (2026-12-09, docs chapter 68) keys, doors, switches and bridges of the flow of play
  const flow = useMemo(() => createFlowPlay(objects), [objects]);
  // (2026-11-16) buggies to ride: E near one gets in (faster, no jumping, flat ground only), E again gets out
  const vehicles = useMemo(() => vehicleSpots(objects), [objects]);
  const riding = useRef(false);
  const carRef = useRef();
  const jumpRequest = useRef(false);
  const jumpTiming = useMemo(() => createJumpTiming(), []);
  const velocityY = useRef(0);
  const progress = useRef();
  const sequence = useMemo(() => createFallSequence(), []);
  const waterView = useMemo(() => createWaterViewState(), []);
  const waterAudio = useMemo(() => createWaterAudio(), []);
  const waterActivity = useRef({ wet: false, distance: 0, x: 0, z: 0 });
  const direction = useRef(new THREE.Vector3());
  const sideways = useRef(new THREE.Vector3());
  const keys = useRef({ forward: false, backward: false, left: false, right: false });
  const resetKeys = () => { keys.current = { forward: false, backward: false, left: false, right: false }; };

  useEffect(() => {
    const [x, y, z] = resolvePlayStart(objects, world, startPos);
    camera.getWorldDirection(direction.current);
    direction.current.y = 0; direction.current.normalize();
    if (direction.current.lengthSq() < 0.1) direction.current.set(0, 0, -1);
    camera.position.set(x, y + PLAYER_EYE_HEIGHT, z);
    if (startLookAt) camera.lookAt(...startLookAt);
    else camera.lookAt(camera.position.x + direction.current.x, camera.position.y, camera.position.z + direction.current.z);
    progress.current = createPlayProgress(objects, world, [x, y, z]);
    dynamics?.restart(clock.elapsedTime);
    flow?.reset();
    onProgress?.(progress.current.arrive([x, y, z]) || progress.current.snapshot());
    velocityY.current = 0;
    riding.current = false;
    jumpTiming.reset();
    resetKeys();
    sequence.reset(); waterView.setSubmerged(false);
    waterActivity.current = { wet: false, distance: 0, x, z };
    const mapping = { KeyW: 'forward', ArrowUp: 'forward', KeyS: 'backward', ArrowDown: 'backward', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right' };
    const down = e => {
      if (mapping[e.code]) { e.preventDefault(); keys.current[mapping[e.code]] = true; }
      if (e.code === 'Space') { e.preventDefault(); jumpRequest.current = true; keys.current.up = true; }
      if (['ShiftLeft', 'ShiftRight', 'KeyC'].includes(e.code)) { e.preventDefault(); keys.current[e.code] = true; }
      // (2026-12-22, docs chapter 94) Q: back to the last open place the player stood (caught in a gap between things)
      if (e.code === 'KeyQ' && controlsRef.current?.isLocked && progress.current && !sequence.effect.pending) {
        const feet = [camera.position.x, camera.position.y - PLAYER_EYE_HEIGHT, camera.position.z];
        const back = progress.current.back(feet);
        camera.position.set(back.feet[0], back.feet[1] + PLAYER_EYE_HEIGHT, back.feet[2]);
        velocityY.current = 0; riding.current = false; jumpTiming.reset();
        onProgress?.(back.progress);
      }
      if (e.code === 'KeyE' && vehicles.length) {
        const feet = [camera.position.x, camera.position.y - PLAYER_EYE_HEIGHT, camera.position.z];
        if (riding.current) riding.current = false;
        else if (vehicles.some(v => Math.hypot(v[0] - feet[0], v[2] - feet[2]) < RIDE.reach && Math.abs(v[1] - feet[1]) < 1.5)) riding.current = true;
        if (window.levelStudioDev) window.levelStudioDev.riding = riding.current;
      }
    };
    const up = e => { if (mapping[e.code]) keys.current[mapping[e.code]] = false; if (e.code === 'Space') keys.current.up = false; keys.current[e.code] = false; };
    document.addEventListener('keydown', down);
    document.addEventListener('keyup', up);
    window.addEventListener('blur', resetKeys);
    const timer = setTimeout(() => { try { controlsRef.current?.lock(); } catch { /* click to lock */ } }, 50);
    // (2026-12-09, docs chapter 68) tools/flow_play_check.mjs puts the player at a spot facing a point (a course's switch
    // is past jumps the tool does not steer); the walking itself stays real input
    if (window.levelStudioDev) window.levelStudioDev.placePlayer = (feet, look, aimHeight = feet[1] + PLAYER_EYE_HEIGHT) => { camera.position.set(feet[0], feet[1] + PLAYER_EYE_HEIGHT, feet[2]); if (look) camera.lookAt(look[0], aimHeight, look[2]); velocityY.current = 0; return true; };
    return () => {
      clearTimeout(timer);
      document.removeEventListener('keydown', down);
      document.removeEventListener('keyup', up);
      window.removeEventListener('blur', resetKeys);
      dynamics?.stop();
      flow?.reset();
      if (window.levelStudioDev) delete window.levelStudioDev.placePlayer;
    };
  }, [camera, startPos, startLookAt, world, objects, onProgress, dynamics, clock, vehicles, jumpTiming, flow, sequence, waterView]);

  useFrame(({ clock }, deltaRaw) => {
    if (sequence.effect.pending) {
      sequence.tick(Math.min(deltaRaw, 0.1), () => {
        const recovery = progress.current.recover();
        dynamics?.restart(clock.elapsedTime);
        camera.position.set(recovery.feet[0], recovery.feet[1] + PLAYER_EYE_HEIGHT, recovery.feet[2]);
        velocityY.current = 0; riding.current = false; jumpTiming.reset(); resetKeys();
        onProgress?.({ ...recovery.progress, message: `${fallNotice(sequence.effect.kind)}。${recovery.progress.message}` });
      });
      return;
    }
    sequence.tick(Math.min(deltaRaw, 0.1), () => {});
    if (!controlsRef.current?.isLocked) return;
    const delta = Math.min(deltaRaw, 0.05);
    const t = clock.elapsedTime;
    if (dynamics) dynamics.update(t);
    const w0 = dynamics ? dynamics.wrap(world) : world;
    const w = riding.current ? rideWorld(w0) : w0;
    // jump: from the ground (the floor is right under the feet and the player is not rising). A press is kept for a
    // moment (JUMP_BUFFER) and still counts just after the feet left the ground (JUMP_GRACE), see core/jumpTiming.js
    if (jumpRequest.current) { jumpRequest.current = false; jumpTiming.press(t); }
    {
      const feet = camera.position.y - PLAYER_EYE_HEIGHT;
      const ground = w.floor(camera.position.x, camera.position.z, feet + 0.02, 0.05);
      if (Number.isFinite(ground) && feet - ground < 0.08 && velocityY.current <= 0.01) jumpTiming.ground(t);
    }
    const wetBefore = waterMotion(w, {x:camera.position.x,y:camera.position.y-PLAYER_EYE_HEIGHT,z:camera.position.z});
    if (riding.current || wetBefore?.swimming) jumpTiming.reset();
    else if (jumpTiming.take(t)) velocityY.current = wetBefore ? SWIMMING.jumpVelocity : JUMP_VELOCITY;
    const forward = Number(keys.current.forward) - Number(keys.current.backward);
    const right = Number(keys.current.right) - Number(keys.current.left);
    camera.getWorldDirection(direction.current);
    if (!wetBefore?.diving) direction.current.y = 0;
    direction.current.normalize();
    sideways.current.setFromMatrixColumn(camera.matrixWorld, 0);
    const distance = WALKING.speed * (riding.current ? RIDE.speed : 1) * delta / Math.max(1, Math.hypot(forward, right));
    let state = advanceWalker(w, { x: camera.position.x, y: camera.position.y - PLAYER_EYE_HEIGHT, z: camera.position.z, vy: velocityY.current },
      (direction.current.x * forward + sideways.current.x * right) * distance,
      (direction.current.z * forward + sideways.current.z * right) * distance, delta,
      { dy: direction.current.y * forward * distance, vertical: Number(!!keys.current.up) - Number(!!(keys.current.ShiftLeft || keys.current.ShiftRight || keys.current.KeyC)) });
    if (dynamics) {
      const moved = dynamics.act(state, delta, t, w);
      // keep carried / pushed positions out of walls
      if (!w.blocked(moved.x, moved.z, moved.y)) state = { ...state, x: moved.x, z: moved.z };
      state.vy = moved.vy;
    }
    camera.position.set(state.x, state.y + PLAYER_EYE_HEIGHT, state.z);
    velocityY.current = state.vy;
    const wet = waterMotion(w, state), activity = waterActivity.current;
    waterView.setSubmerged(!!wet && camera.position.y < wet.surface);
    if (wet) {
      activity.distance += Math.min(0.2, Math.hypot(state.x-activity.x, state.z-activity.z));
      if (!activity.wet || activity.distance > (wet.swimming ? 1.1 : 1.5)) {
        waterAudio.play(!activity.wet ? 'water' : wet.swimming ? 'swim' : 'step');
        waterView.disturb([state.x,wet.surface+0.04,state.z]);
        activity.distance = 0;
      }
    }
    Object.assign(activity,{wet:!!wet,x:state.x,z:state.z});
    // (2026-11-24, docs chapter 49) the feet, read by tools/exe_check.mjs to count how far a walk went (not only whether the view changed)
    if (typeof window !== 'undefined') window.__playerFeet = [state.x, state.y, state.z];
    // (chapter 94) an open place to come back to with Q, a few times a second while on the ground
    if (!riding.current && state.vy <= 0.01 && t - (waterActivity.current.safeAt || 0) > 0.25) { waterActivity.current.safeAt = t; progress.current.remember([state.x, state.y, state.z]); }
    // the car drawn round the player while riding
    if (carRef.current) {
      carRef.current.visible = riding.current;
      if (riding.current) { carRef.current.position.set(state.x + direction.current.x * 0.5, state.y, state.z + direction.current.z * 0.5); carRef.current.rotation.set(0, Math.atan2(direction.current.x, direction.current.z), 0); }
    }
    // developer tools (tools/diorama_play_check.mjs) read where the feet are to measure the real walking speed
    // (2026-12-08, docs chapter 65) and which way the view faces on the ground (tools/play_walk_check.mjs steers with it)
    if (window.levelStudioDev) window.levelStudioDev.player = { feet: [state.x, state.y, state.z], t: performance.now(), facing: [direction.current.x, direction.current.z], water: wet ? (wet.diving ? 'dive' : wet.swimming ? 'swim' : 'wade') : null };
    if (state.y < -30 || w.dangerous(state.x, state.z, state.y)) {
      const hazard = w.hazardAt?.(state.x, state.z, state.y);
      const kind = state.y < -30 ? 'pit' : liquidType(hazard);
      const surface = hazard ? (hazard.surfaceY ?? hazard.pos[1] + hazard.size[1]/2) : state.y;
      sequence.start(kind, [state.x, surface, state.z]);
      waterAudio.play(kind);
      onProgress?.(progress.current.note(fallNotice(kind)));
      resetKeys();
    } else {
      const update = progress.current.arrive([state.x, state.y, state.z]);
      const said = flow?.update([state.x, state.y, state.z], t);
      if (said) onProgress?.(progress.current.note(said));
      else if (update) onProgress?.(update);
    }
  });
  return (
    <>
      <WaterExperience sequence={sequence} waterView={waterView} audio={waterAudio} wholeUnderwater={objects.some(o=>o.diorama?.env?.underwater)} />
      <PointerLockControls ref={controlsRef} onLock={onLock} onUnlock={() => { resetKeys(); onUnlock?.(); }} args={[camera, gl.domElement]} />
      {vehicles.length > 0 && (
        <group ref={carRef} visible={false}>
          <mesh position={[0, 0.7, 0.3]}><boxGeometry args={[1.5, 0.4, 2.6]} /><meshStandardMaterial color="#c8503a" /></mesh>
          <mesh position={[0, 1.0, 1.25]}><boxGeometry args={[1.4, 0.25, 0.6]} /><meshStandardMaterial color="#8a3a2a" /></mesh>
          {[[-0.85, -0.6], [0.85, -0.6], [-0.85, 1.2], [0.85, 1.2]].map(([x, z]) => (
            <mesh key={`${x},${z}`} position={[x, 0.45, z]} rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[0.45, 0.45, 0.4, 14]} /><meshStandardMaterial color="#1e1e22" /></mesh>
          ))}
        </group>
      )}
    </>
  );
}
