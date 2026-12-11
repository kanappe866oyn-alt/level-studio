// (2026-12-09, docs chapter 68) The flow of play during a test play: walk to a key to take it, walk to its door with
// the key to open it, step on a switch to open its door or bring out its bridge. The state lives in playFlow
// (render/geometry.js): the renderer draws from it and the walking world (dynamics.js) stops or holds the body by it.
import { playFlow } from './render/geometry.js';

const TAKE = 1.4;   // how near a key's stand the feet must come (m)
const OPEN = 2.4;   // how near a door, holding its key
const PRESS = 1.0;  // how near a switch's middle

export function flowPieces(objects) {
  return (objects || []).filter(o => o?.diorama?.flow).map(o => ({ ...o.diorama.flow, name: o.diorama.title || o.name }));
}

export function createFlowPlay(objects) {
  const pieces = flowPieces(objects);
  if (!pieces.length) return null;
  const keys = pieces.filter(p => p.role === 'key');
  const switches = pieces.filter(p => p.role === 'switch');
  const doors = pieces.filter(p => p.role === 'door');
  const bridges = pieces.filter(p => p.role === 'bridge');
  const near = (feet, p, r, dy = 1.6) => Math.hypot(feet[0] - p[0], feet[2] - p[2]) <= r && Math.abs(feet[1] - p[1]) <= dy;
  let told = null;
  const done = id => playFlow.at.has(id);
  const snapshot = () => ({
    keys: keys.filter(k => done(k.id)).length, keyTotal: keys.length,
    opened: [...doors, ...bridges].filter(d => done(d.id)).map(d => d.id),
    pressed: switches.filter(s => done(s.id)).map(s => s.id),
  });
  const publish = () => { if (typeof window !== 'undefined' && window.levelStudioDev) window.levelStudioDev.flow = snapshot(); };
  return {
    reset() { playFlow.at.clear(); told = null; publish(); },
    snapshot,
    // after each step of the walk: what happened, as a message for the play bar (null: nothing new)
    update(feet, t) {
      let message = null;
      for (const k of keys) {
        if (done(k.id) || !near(feet, k.p, TAKE)) continue;
        playFlow.at.set(k.id, t);
        message = '鍵を手に入れた。鍵の扉へ行こう';
      }
      for (const s of switches) {
        if (done(s.id) || !near(feet, s.p, PRESS, 0.6)) continue;
        playFlow.at.set(s.id, t);
        // (two switches may open the same door: the second only lights)
        if (!done(s.opens)) playFlow.at.set(s.opens, t + 0.15);
        const what = pieces.find(p => p.id === s.opens);
        message = what?.role === 'bridge' ? (what.kind === 'bridge' ? 'スイッチを押した。橋が出た' : 'スイッチを押した。スタートへの近道の橋が出た')
          : what?.oneWay ? 'スイッチを押した。近道の扉が開いた' : 'スイッチを押した。扉が開いた';
      }
      for (const d of doors) {
        if (done(d.id) || !near(feet, d.p, OPEN)) { if (told === d.id && !near(feet, d.p, OPEN + 1.5)) told = null; continue; }
        const key = keys.find(k => k.id === d.needs);
        if (key && done(key.id)) { playFlow.at.set(d.id, t); message = '鍵で扉を開けた'; }
        else if (told !== d.id) { told = d.id; message = key ? '鍵がかかっている。鍵を探そう' : d.oneWay ? '向こう側からしか開かない扉だ' : 'スイッチで開く扉だ。スイッチを探そう'; }
      }
      if (message) publish();
      return message;
    },
  };
}
