// (2026-12-19) Where a moving mechanism's parts are at a moment, in the frame of its pivot group, and the same motion
// as keyframes for a GLB copy, so a stage taken to Blender or Unity keeps its lifts, spinning bars, pistons and
// folding platforms moving.
//
// innerPose is what the editor draws each frame (DioramaObject.jsx AnimatedGroup) and what the GLB keyframes sample:
// one rule, so the copy moves the way the editor does.
//
// Only motions that repeat by themselves go into the file (spin, swing, lift, blink, slide, scroll). Motions that wait
// for the player (a floor that falls when stepped on, rising lava, doors, bridges and keys of the flow of play) stay
// still in the copy: they need the game's own rules.
import { animState } from './geometry.js';

// the inner group's position, rotation (x, y, z Euler, radians), scale and visibility for one animState result
export function innerPose(anim, s, ry = 0, playing = false) {
  const pose = { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1], visible: true };
  if (anim.type === 'spin') {
    if (anim.axis === 'z') pose.rotation[2] = s.angle; else if (anim.axis === 'x') pose.rotation[0] = s.angle; else pose.rotation[1] = s.angle;
  } else if (anim.type === 'swing') {
    if (anim.axis === 'z') pose.rotation[2] = s.angle; else pose.rotation[0] = s.angle;
  } else if (anim.type === 'rise') {
    // rising lava / water only exists during test play
    pose.visible = playing;
    pose.position[1] = s.dy;
  } else if (anim.type === 'lift' || anim.type === 'collapse') {
    pose.position[1] = s.dy;
  } else if (anim.type === 'flow') {
    // (2026-12-09, docs chapter 68) keys, doors, switches and bridges of the flow of play (flowPlay.js)
    pose.visible = !!s.visible;
    pose.position[1] = s.dy || 0;
    if (s.angle !== undefined) pose.rotation[1] = s.angle;
  } else if (anim.type === 'blink') {
    pose.visible = s.scale > 0.03;
    pose.scale[2] = s.scale;
  } else if ((anim.type === 'slide' || anim.type === 'scroll') && anim.dir) {
    // dir is in piece space; the outer group carries the yaw, so convert back to the pivot's local axes
    const c = Math.cos(ry), sn = Math.sin(ry);
    const lx = anim.dir[0] * c - anim.dir[2] * sn, lz = anim.dir[0] * sn + anim.dir[2] * c;
    pose.position = [lx * s.offset, 0, lz * s.offset];
  }
  return pose;
}

// seconds one cycle takes, or null for a motion that does not repeat by itself
export function motionCycle(anim) {
  if (!anim) return null;
  const finite = v => Number.isFinite(v) && v > 0;
  if (anim.type === 'spin') return finite(Math.abs(anim.speed)) ? 2 * Math.PI / Math.abs(anim.speed) : null;
  if (anim.type === 'scroll') return finite(anim.period) && finite(Math.abs(anim.speed)) ? anim.period / Math.abs(anim.speed) : null;
  if (anim.type === 'swing' || anim.type === 'lift' || anim.type === 'blink') return finite(anim.period) ? anim.period : null;
  if (anim.type === 'slide') return finite(anim.period) && anim.dir ? anim.period : null;
  return null;
}

// The whole clip is LOOP seconds. Each mechanism makes a whole number of its cycles in it (its speed changes by a few
// per cent at most), so every part comes back to where it started at the same moment and the clip loops without a jump.
export const LOOP = 60;
const SAMPLES_PER_CYCLE = 24;

const quatFromEuler = ([x, y, z]) => {
  // XYZ order, the same as three.js Euler's default
  const c1 = Math.cos(x / 2), c2 = Math.cos(y / 2), c3 = Math.cos(z / 2);
  const s1 = Math.sin(x / 2), s2 = Math.sin(y / 2), s3 = Math.sin(z / 2);
  return [s1 * c2 * c3 + c1 * s2 * s3, c1 * s2 * c3 - s1 * c2 * s3, c1 * c2 * s3 + s1 * s2 * c3, c1 * c2 * c3 - s1 * s2 * s3];
};

// keyframes for one mechanism: { times, position?, quaternion?, scale?, cycles } or null. Only the channels the motion
// changes are given. A part that is folded away gets a near-zero scale (a GLB has no "hidden" key).
export function bakeMotion(anim, ry = 0, loop = LOOP) {
  const cycle = motionCycle(anim);
  if (!cycle) return null;
  const cycles = Math.max(1, Math.round(loop / cycle));
  const stretch = cycles * cycle / loop; // clip time t shows the mechanism at its own time t * stretch
  const count = cycles * SAMPLES_PER_CYCLE + 1;
  const times = new Float32Array(count), pos = new Float32Array(count * 3), quat = new Float32Array(count * 4), scale = new Float32Array(count * 3);
  let prevQ = null;
  for (let i = 0; i < count; i++) {
    const t = i === count - 1 ? loop : (loop * i) / (count - 1);
    times[i] = t;
    const p = innerPose(anim, animState(anim, t * stretch), ry, false);
    pos.set(p.position, i * 3);
    let q = quatFromEuler(p.rotation);
    // keep neighbouring keys on the same side so the in-between turns the short way
    if (prevQ && prevQ[0] * q[0] + prevQ[1] * q[1] + prevQ[2] * q[2] + prevQ[3] * q[3] < 0) q = q.map(v => -v);
    quat.set(q, i * 4); prevQ = q;
    const sc = p.visible ? p.scale : [0.001, 0.001, 0.001];
    scale.set(sc, i * 3);
  }
  const changes = (arr, n) => { for (let i = n; i < arr.length; i++) if (Math.abs(arr[i] - arr[i % n]) > 1e-5) return true; return false; };
  const out = { times, cycles };
  if (changes(pos, 3)) out.position = pos;
  if (changes(quat, 4)) out.quaternion = quat;
  if (changes(scale, 3)) out.scale = scale;
  return out.position || out.quaternion || out.scale ? out : null;
}
