// Moving mechanisms during test play: lifts, folding platforms, turning gears, moving platforms, sliding blocks,
// pistons, swinging hammers, sweeping bars, patrolling enemies, conveyors, wind and springs.
// Wraps the static walking world so the existing walker (advanceWalker) sees everything where it is now.
import { WALKING } from '../core/spatialGeometry.js';
import { dioramaDynamicColliders, dioramaActors, dioramaSwimActors } from './collision.js';
import { animState, playClock, touchedFloors } from './render/geometry.js';
import { SLIP } from './mechanics.js';

const rot = (x, z, a) => [x * Math.cos(a) + z * Math.sin(a), -x * Math.sin(a) + z * Math.cos(a)];

function contains(c, x, z, pad = 0) {
  if (c.shape === 'cyl') return Math.hypot(x - c.pos[0], z - c.pos[2]) <= c.size[0] / 2 + pad;
  const dx = x - c.pos[0], dz = z - c.pos[2];
  const a = -(c.ry || 0);
  const lx = dx * Math.cos(a) + dz * Math.sin(a), lz = -dx * Math.sin(a) + dz * Math.cos(a);
  return Math.abs(lx) <= c.size[0] / 2 + pad && Math.abs(lz) <= c.size[2] / 2 + pad;
}

// Where an animated collider is at time t (position, yaw, whether it is there at all).
export function placeAt(d, t) {
  const s = animState(d.anim, t);
  const c = { ...d, pos: [...d.pos], active: true };
  const a = d.anim;
  if (a.type === 'lift' || a.type === 'rise' || a.type === 'collapse') { c.pos[1] += s.dy; if(a.type==='collapse')c.active=s.active; }
  else if (a.type === 'blink') c.active = s.visible && s.scale > 0.5;
  // (2026-12-09, docs chapter 68) a door stops the body until opened, a bridge holds it once out (flowPlay.js)
  else if (a.type === 'flow') c.active = !!s.active;
  else if (a.type === 'slide' && a.dir) { c.pos[0] += a.dir[0] * s.offset; c.pos[1] += (a.dir[1] || 0) * s.offset; c.pos[2] += a.dir[2] * s.offset; }
  else if (a.type === 'spin' && d.shape !== 'cyl' && a.center && (a.axis || 'y') === 'y') {
    const [x, z] = rot(c.pos[0] - a.center[0], c.pos[2] - a.center[2], s.angle);
    c.pos[0] = a.center[0] + x; c.pos[2] = a.center[2] + z; c.ry = d.ry + s.angle;
  } else if (a.type === 'swing' && a.center) {
    // rotate the offset from the pivot about the anim frame's x (or z) axis
    const yaw = a.ry || 0;
    let [ox, oz] = rot(c.pos[0] - a.center[0], c.pos[2] - a.center[2], -yaw);
    let oy = c.pos[1] - a.center[1];
    const ang = s.angle;
    if ((a.axis || 'x') === 'x') { const y2 = oy * Math.cos(ang) - oz * Math.sin(ang); oz = oy * Math.sin(ang) + oz * Math.cos(ang); oy = y2; }
    else { const x2 = ox * Math.cos(ang) - oy * Math.sin(ang); oy = ox * Math.sin(ang) + oy * Math.cos(ang); ox = x2; }
    const [wx, wz] = rot(ox, oz, yaw);
    c.pos = [a.center[0] + wx, a.center[1] + oy, a.center[2] + wz];
  }
  return c;
}

export function createDioramaDynamics(objects) {
  const dynamic = dioramaDynamicColliders(objects);
  const actors = dioramaActors(objects);
  const currents = dioramaSwimActors(objects).filter(a => a.swimPush);
  if (!dynamic.length && !actors.length && !currents.length) return null;
  let current = [], previous = [], lastT = null;
  // ice (2026-11-16): the player keeps sliding the way they were going; the keys only steer a little
  let slide = [0, 0], last = null, lastV = [0, 0];
  function update(t) {
    previous = lastT === null ? dynamic.map(d => placeAt(d, t)) : current;
    current = dynamic.map(d => placeAt(d, t));
    lastT = t;
  }
  const top = c => c.pos[1] + c.size[1] / 2;
  const overlapsBody = (c, x, z, y, pad) => {
    const bottom = c.pos[1] - c.size[1] / 2;
    return top(c) > y + 0.02 && bottom < y + WALKING.height && contains(c, x, z, pad);
  };

  function wrap(world, sampled = null) {
    return {
      ...world,
      waterFlowAt(x, z, y) {
        const push = [0, 0, 0];
        for (const a of currents) if (Math.abs(y - a.pos[1]) <= a.size[1] / 2 && contains(a, x, z)) a.swimPush.forEach((v, i) => { push[i] += v; });
        return push;
      },
      floor(x, z, footY, maxRise = WALKING.stepHeight) {
        let best = world.floor(x, z, footY, maxRise);
        for (const c of sampled || current) {
          if (!c.active || !c.walk || !contains(c, x, z)) continue;
          const h = top(c);
          if (h <= footY + maxRise + 1e-5 && h > best) best = h;
        }
        return best;
      },
      blocked(x, z, footY, allowStep = true) {
        if (world.blocked(x, z, footY, allowStep)) return true;
        for (const c of sampled || current) {
          if (!c.active || allowStep && c.walk || c.hazard) continue;
          if (overlapsBody(c, x, z, footY, WALKING.radius * 0.8)) return true;
        }
        return false;
      },
      dangerous(x, z, y) {
        if (world.dangerous(x, z, y)) return true;
        for (const c of sampled || current) if (c.active && c.hazard && overlapsBody(c, x, z, y, WALKING.radius * 0.6)) return true;
        return false;
      },
      hazardAt(x, z, y) {
        const fixed = world.hazardAt?.(x, z, y);
        if (fixed) return fixed;
        const c = (sampled || current).find(c => c.active && c.hazard && overlapsBody(c, x, z, y, WALKING.radius * 0.6));
        if (!c) return undefined;
        return c;
      },
    };
  }

  // After the walker moved: carry the player with what they stand on, push them, launch on springs.
  function act(state, dt, t, world = null) {
    let { x, y, z, vy } = state;
    const standing = Math.abs(vy) < 0.01;
    let launched = false;
    if (standing) {
      current.forEach((c, i) => {
        if (!c.active || !c.walk || Math.abs(top(c) - y) > 0.08 || !contains(c, x, z)) return;
        if(c.anim.type==='collapse'){
          const at=touchedFloors.get(c.anim.contactId);
          if(at===undefined||t-at>=c.anim.recover)touchedFloors.set(c.anim.contactId,t);
        }
        if (c.anim.type === 'spin' && c.anim.center) {
          const [nx, nz] = rot(x - c.anim.center[0], z - c.anim.center[2], c.anim.speed * dt);
          x = c.anim.center[0] + nx; z = c.anim.center[2] + nz;
        }
        if (c.anim.type === 'slide') { const p = previous[i]; if (p) { x += c.pos[0] - p.pos[0]; z += c.pos[2] - p.pos[2]; } }
        if (c.spring) { vy = c.spring; launched = true; }
      });
      for (const a of actors) {
        if (Math.abs(a.pos[1] + a.size[1] / 2 - y) > 0.08 || !contains(a, x, z)) continue;
        if (a.spring) { vy = a.spring; launched = true; }
        if (a.push) { x += a.push[0] * dt; z += a.push[1] * dt; }
      }
    }
    // sliding blocks and pistons shove the player the way they are moving instead of trapping them
    current.forEach((c, i) => {
      if (c.anim.type !== 'slide' || c.walk || c.hazard || !c.active) return;
      if (!overlapsBody(c, x, z, y, WALKING.radius)) return;
      const p = previous[i];
      let mx = p ? c.pos[0] - p.pos[0] : 0, mz = p ? c.pos[2] - p.pos[2] : 0;
      if (Math.hypot(mx, mz) < 1e-4 && c.anim.dir) { mx = c.anim.dir[0] * 0.02; mz = c.anim.dir[2] * 0.02; }
      x += mx * 1.3; z += mz * 1.3;
    });
    // ice: most of the speed carries on, the walker's own step (the keys) only steers; leaving the ice stops the slide
    const onIce = standing && actors.some(a => a.slip && Math.abs(a.pos[1] + a.size[1] / 2 - y) < 0.08 && contains(a, x, z));
    if (last && dt > 0) {
      const mx = state.x - last.x, mz = state.z - last.z;
      if (onIce) {
        if (!slide[0] && !slide[1]) slide = [...lastV];
        const k = Math.min(1, SLIP.grip * dt);
        slide = [slide[0] + (mx / dt - slide[0]) * k, slide[1] + (mz / dt - slide[1]) * k];
        const nx = last.x + mx * 0.15 + slide[0] * dt, nz = last.z + mz * 0.15 + slide[1] * dt;
        if (!world?.blocked(nx, nz, y)) { x += nx - state.x; z += nz - state.z; } else slide = [0, 0];
      } else slide = [0, 0];
      lastV = [(x - last.x) / dt, (z - last.z) / dt];
    }
    last = { x, z };
    return { x, y, z, vy, launched, t, onIce };
  }

  // rising lava / water restarts from the bottom when play starts and after each respawn
  const restart = t => { playClock.start = t; touchedFloors.clear(); lastT = null; slide = [0, 0]; last = null; };
  const stop = () => { playClock.start = null; touchedFloors.clear(); };
  const rising = dynamic.find(d => d.anim.type === 'rise');
  return { update, wrap, sample: (t, world) => wrap(world, dynamic.map(d => placeAt(d, t))), act, restart, stop, rising: rising ? rising.anim : null, current: () => current, hasMechanisms: dynamic.length > 0 || actors.length > 0 };
}
