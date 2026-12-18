// (2026-12-09, docs chapter 68) The flow of play during a test play: walk to a key to take it, walk to its door with
// the key to open it, step on a switch to open its door or bring out its bridge. The state lives in playFlow
// (render/geometry.js): the renderer draws from it and the walking world (dynamics.js) stops or holds the body by it.
import { playFlow } from './render/geometry.js';
import { dioramaSwimActors } from './collision.js';
import { localXZ } from '../core/spatialGeometry.js';

const TAKE = 1.4;   // how near a key's stand the feet must come (m)
const OPEN = 2.4;   // how near a door, holding its key
const PRESS = 1.0;  // how near a switch's middle

export function flowPieces(objects) {
  return (objects || []).filter(o => o?.diorama?.flow).map(o => ({ ...o.diorama.flow, name: o.diorama.title || o.name }));
}

export function createFlowPlay(objects) {
  const pieces = flowPieces(objects);
  const rings = dioramaSwimActors(objects).filter(a => a.swimRing);
  if (!pieces.length && !rings.length) return null;
  const keys = pieces.filter(p => p.role === 'key');
  const switches = pieces.filter(p => p.role === 'switch');
  const doors = pieces.filter(p => p.role === 'door');
  const bridges = pieces.filter(p => p.role === 'bridge');
  const near = (feet, p, r, dy = 1.6) => Math.hypot(feet[0] - p[0], feet[2] - p[2]) <= r && Math.abs(feet[1] - p[1]) <= dy;
  let told = null;
  let touching = new Set();
  const done = id => playFlow.at.has(id);
  const snapshot = () => ({
    keys: keys.filter(k => done(k.id)).length, keyTotal: keys.length,
    opened: [...doors, ...bridges].filter(d => done(d.id)).map(d => d.id),
    pressed: switches.filter(s => done(s.id)).map(s => s.id),
    ...(rings.length ? { hoops: rings.filter(r => done(r.id)).length, hoopTotal: rings.length } : {}),
  });
  const publish = () => { if (typeof window !== 'undefined' && window.levelStudioDev) window.levelStudioDev.flow = snapshot(); };
  return {
    reset() { playFlow.at.clear(); touching.clear(); told = null; publish(); },
    snapshot,
    // after each step of the walk: what happened, as a message for the play bar (null: nothing new)
    update(feet, t) {
      let message = null;
      for (const r of rings) {
        const [x, z] = localXZ({ pos: r.pos, rot: [0, r.ry, 0] }, feet[0], feet[2]);
        if (!done(r.id) && Math.abs(x) <= r.size[0] / 2 && Math.abs(z) <= r.size[2] / 2 && Math.abs(feet[1] - r.pos[1]) <= r.size[1] / 2) {
          playFlow.at.set(r.id, t); message = `水中の輪をくぐった（${rings.filter(r => done(r.id)).length}/${rings.length}）`;
        }
      }
      const nextTouch=new Set();
      for(const d of doors){
        if(d.kind==='timed'){
          const opening=((t%(d.period||10))+(d.period||10))%(d.period||10)>=(d.period||10)-(d.openSeconds||6);
          if(opening||done(d.id)&&near(feet,d.p,OPEN))playFlow.at.set(d.id,t-.7);else playFlow.at.delete(d.id);
        }else if(d.kind==='pressure'){
          const controller=switches.find(s=>s.id===d.needs),dir=d.direction;
          const side=p=>(p[0]-d.p[0])*dir[0]+(p[2]-d.p[2])*dir[1];
          // Return from the protected side is always possible. A time limit
          // must not lock the player inside the treasure room after it closes.
          if(dir&&controller&&side(feet)*side(controller.p)<0&&near(feet,d.p,OPEN))playFlow.at.set(d.id,t-.7);
          const pressed=playFlow.at.get(d.needs);
          if(done(d.id)&&t-pressed>d.holdSeconds&&!near(feet,d.p,OPEN))playFlow.at.delete(d.id);
        }
      }
      for (const k of keys) {
        if (done(k.id) || !near(feet, k.p, TAKE)) continue;
        playFlow.at.set(k.id, t);
        message = '鍵を手に入れた。鍵の扉へ行こう';
      }
      for (const s of switches) {
        if(s.kind==='timed')continue;
        const on=near(feet,s.p,PRESS,.6);
        if(on)nextTouch.add(s.id);
        if(s.kind==='pressure'){
          if(on){playFlow.at.set(s.id,t);playFlow.at.set(s.opens,t-.7);if(!touching.has(s.id))message='圧力板を踏んだ。扉が閉まる前に進もう';}
          continue;
        }
        if(s.kind==='sequence'){
          if(!on||touching.has(s.id)||done(s.opens))continue;
          const expected=s.controls.find(id=>!done(id));
          if(expected!==s.id){for(const id of s.controls)playFlow.at.delete(id);message='順番が違う。1番からやり直そう';continue;}
          playFlow.at.set(s.id,t);
          if(s.controls.every(done)){playFlow.at.set(s.opens,t);message='1→2→3の順に押した。扉が開いた';}
          else message=`${s.order+1}番を押した。次は${s.order+2}番へ`;
          continue;
        }
        if (done(s.id) || !near(feet, s.p, PRESS, 0.6)) continue;
        playFlow.at.set(s.id, t);
        // (two switches may open the same door: the second only lights)
        if (!done(s.opens)) playFlow.at.set(s.opens, t + 0.15);
        const what = pieces.find(p => p.id === s.opens);
        message = what?.role === 'bridge' ? (what.kind === 'bridge' ? 'スイッチを押した。橋が出た' : 'スイッチを押した。スタートへの近道の橋が出た')
          : what?.oneWay ? 'スイッチを押した。近道の扉が開いた' : 'スイッチを押した。扉が開いた';
      }
      for (const d of doors) {
        if(['sequence','timed','pressure'].includes(d.kind))continue;
        if (done(d.id) || !near(feet, d.p, OPEN)) { if (told === d.id && !near(feet, d.p, OPEN + 1.5)) told = null; continue; }
        const key = keys.find(k => k.id === d.needs);
        if (key && done(key.id)) { playFlow.at.set(d.id, t); message = '鍵で扉を開けた'; }
        else if (told !== d.id) { told = d.id; message = key ? '鍵がかかっている。鍵を探そう' : d.oneWay ? '向こう側からしか開かない扉だ' : 'スイッチで開く扉だ。スイッチを探そう'; }
      }
      touching=nextTouch;
      if (message) publish();
      return message;
    },
  };
}
