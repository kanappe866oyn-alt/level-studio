import { WALKING } from './spatialGeometry.js';

// Test-play state belongs to one run, never to the saved stage.
export function createPlayProgress(objects, world, startFeet) {
  const targets = objects.filter(o => o.role === 'checkpoint' || o.role === 'goal').flatMap(o => {
    const [x, y, z] = o.pos;
    if (o.diorama?.swimTarget && world.waterAt?.(x,z,y)?.waterKind === 'dive' && !world.blocked(x,z,y,false) && !world.dangerous(x,z,y)) return [{id:o.id,role:o.role,name:o.name,feet:[x,y,z],swim:true}];
    const floor = world.floor(x, z, y - o.size[1] / 2);
    if (!Number.isFinite(floor) || Math.abs(floor - (y - o.size[1] / 2)) > 0.12 || world.dangerous(x, z, floor) || world.waterAt?.(x,z,floor)) return [];
    return [{ id: o.id, role: o.role, name: o.name || (o.role === 'goal' ? 'ゴール' : 'チェックポイント'), feet: [x, floor, z] }];
  });
  const visited = new Set();
  let nearby = new Set();
  let active = null, goalReached = false, respawn = [...startFeet];
  const safe = [];
  let message = 'チェックポイントに着くと、そこからやり直せます';
  const snapshot = () => ({ checkpointCount: visited.size, checkpointTotal: targets.filter(t => t.role === 'checkpoint').length,
    hasGoal: targets.some(t => t.role === 'goal'), goalReached, activeName: active?.name || '開始地点', message });
  const reachable = (feet, target) => {
    const distance = Math.hypot(feet[0] - target[0], feet[2] - target[2]);
    if (distance > 0.9 || Math.abs(feet[1] - target[1]) > 0.12) return false;
    let y = feet[1];
    const steps = Math.max(1, Math.ceil(distance / 0.08));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps, x = feet[0] + (target[0] - feet[0]) * t, z = feet[2] + (target[2] - feet[2]) * t;
      const floor = world.floor(x, z, y);
      if (!Number.isFinite(floor) || Math.abs(floor - y) > WALKING.stepHeight || world.blocked(x, z, floor) || world.dangerous(x, z, floor)) return false;
      y = floor;
    }
    return Math.abs(y - target[1]) <= 0.12;
  };
  const swimReachable=(feet,target)=>{
    const distance=Math.hypot(...feet.map((v,i)=>v-target[i]));
    if(distance>.9)return false;
    const steps=Math.max(1,Math.ceil(distance/.08));
    for(let i=0;i<=steps;i++){
      const p=feet.map((v,j)=>v+(target[j]-v)*i/steps);
      if(world.waterAt?.(p[0],p[2],p[1])?.waterKind!=='dive'||world.blocked(p[0],p[2],p[1],false)||world.dangerous(p[0],p[2],p[1]))return false;
    }
    return true;
  };
  return {
    snapshot,
    arrive(feet) {
      let changed = false;
      const nextNearby = new Set();
      for (const target of targets) {
        if (target.swim) {
          if (!swimReachable(feet,target.feet)) continue;
        } else if (!reachable(feet, target.feet)) continue;
        nextNearby.add(target.id);
        if (nearby.has(target.id) || (target.role === 'goal' ? goalReached : active?.id === target.id)) continue;
        if (target.role === 'checkpoint') {
          visited.add(target.id); active = target; respawn = [...target.feet];
          message = `${target.name}に着きました。ここからやり直せます`;
        } else {
          goalReached = true; message = `${target.name}に到着しました`;
        }
        changed = true;
      }
      nearby = nextNearby;
      return changed ? snapshot() : null;
    },
    // (2026-12-09, docs chapter 68) a message from the flow of play (a key taken, a door opened)
    note(text) { message = text; return { ...snapshot(), flow: true }; },
    // (2026-12-22, docs chapter 94) the places the player last stood on open floor (nothing within 0.5 m on any side, not
    // a hazard), one every metre walked, the last 24: Q takes the player back to one when caught in a gap
    remember(feet) {
      if (world.blocked(feet[0], feet[2], feet[1]) || world.dangerous(feet[0], feet[2], feet[1]) || world.waterAt?.(feet[0], feet[2], feet[1])) return false;
      const floor = world.floor(feet[0], feet[2], feet[1] + 0.05, 0.1);
      if (!Number.isFinite(floor) || Math.abs(floor - feet[1]) > 0.08) return false;
      for (const [dx, dz] of [[0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5]]) {
        const f = world.floor(feet[0] + dx, feet[2] + dz, feet[1] + 0.3, 0.6);
        if (!Number.isFinite(f) || Math.abs(f - feet[1]) > WALKING.stepHeight || world.blocked(feet[0] + dx, feet[2] + dz, f) || world.dangerous(feet[0] + dx, feet[2] + dz, f)) return false;
      }
      const last = safe[safe.length - 1];
      if (last && Math.hypot(last[0] - feet[0], last[2] - feet[2]) < 1 && Math.abs(last[1] - feet[1]) < 0.5) return false;
      safe.push([feet[0], floor, feet[2]]);
      if (safe.length > 24) safe.shift();
      return true;
    },
    // the latest open place at least 1.5 m from where the player is caught (else the latest, else the restart point)
    back(feet) {
      const away = [...safe].reverse().find(p => Math.hypot(p[0] - feet[0], p[2] - feet[2]) >= 1.5 || Math.abs(p[1] - feet[1]) > 1);
      const to = away || safe[safe.length - 1] || respawn;
      message = '前の場所に戻りました';
      return { feet: [...to], progress: { ...snapshot(), flow: true } };
    },
    recover() {
      nearby = new Set(active ? [active.id] : []);
      message = `${active?.name || '開始地点'}からやり直します`;
      return { feet: [...respawn], progress: snapshot() };
    },
  };
}
