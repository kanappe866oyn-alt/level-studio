// (2026-12-09, docs chapter 68) Play a stage's flow with the test play's own walk (tools/diorama_room_walk.mjs
// walkRooms: walkingPhysics.advanceWalker frame by frame along the checker's path), one leg per step and each leg in
// the state the game is in then (doors shut until opened, bridges out until their switch):
//   start -> key (or switch) -> through its door -> the chest / the goal; the far end's switch -> over the bridge or
//   through the short-cut door -> back toward the start.
// It also walks the other way to prove a door holds: with the door still shut, the place behind it is not reached.
// A course leg that needs jumps is not walked here (walkRooms does not jump): it is marked `jump` and left to the
// checker's graph and the test play.
//   node tools/flow_walk.mjs                          (the cases below)
//   FLOW_CASES='[["…","free",2101]]' OUT=output/play-flow-2026-12-09/walk.json node tools/flow_walk.mjs
import fs from 'node:fs';
import { generateDiorama } from '../src/diorama/generate.js';
import { flowStateObjects } from '../src/diorama/flow.js';
import { buildNavigation } from '../src/diorama/validate.js';
import { walkNavSection, walkSections73 } from './athletic_walk73.mjs';
import { walkConnections73 } from './athletic_connections73.mjs';

export const FLOW_WALK_CASES = [
  ['お屋敷の中を探検して、鍵を探して扉を開ける', 'free', 2101],
  ['港と砂浜と灯台の岬と裏山がある小さな島をまるごと、鍵を探して扉を開ける', 'free', 2201],
  ['らせんのコースで、奥まで行くとスタートへの近道が開く', 'athletic', 3],
  ['溶岩の火山を登るアスレチックで、上から下へ降りて戻る', 'athletic', 8],
  ['学校の中で撃ち合い、スイッチで扉が開く', 'fps', 2107],
  ['港町で撃ち合い、鍵を取ると扉が開く', 'fps', 11],
];

async function walker() {
  process.env.CASES ??= '[]';
  return (await import('./diorama_room_walk.mjs')).walkRooms;
}

// one leg: walk from `from` to `to` in the given state of play
function leg(walkRooms, objects, from, to, name, athletic, plan = null) {
  const row = walkRooms({ objects, report: { playStart: from }, plan: { districts: [{ name, p: to }] } }, { downhill: true })[0];
  if (row.ok || !athletic) return { name, ...row };
  if (row.why !== 'no path') {
    const jumped=walkNavSection(objects,{id:'flow',connect:true,p0:[from[0],from[2]],p1:[to[0],to[2]],h0:from[1],h1:to[1]});
    if(!jumped.ok&&plan?.sectionLines?.length){
      const course={objects,report:{playStart:from},plan:{...plan,districts:[{id:'flow-target',name,p:to}]}};
      const sections=walkSections73(course),connections=sections.every(s=>s.ok)&&walkConnections73(course,sections);
      if(connections?.ok)return {name,ok:true,jump:true,method:'actual obstacle crossings and connectors',sections:sections.length};
    }
    return {name,...jumped,jump:true};
  }
  // a course leg with no walking path: is there one with jumps?
  const nav = buildNavigation(objects, { athletic: true });
  const a = nav.nearest(from[0], from[2], from[1], 2.5, 1.2), b = nav.nearest(to[0], to[2], to[1], 2.5, 1.2);
  return { name, ok: nav.search(a).reached(b), jump: true, why: 'ジャンプが要る区間（グラフで確認）' };
}

export async function walkFlow(result) {
  const walkRooms = await walker();
  const { objects, plan } = result;
  const flow = plan.flow;
  if (!flow) return { legs: [], holds: [], ok: false, why: 'no flow' };
  const athletic = plan.mode === 'athletic';
  const walkLeg=(objects,from,to,name)=>leg(walkRooms,objects,from,to,name,athletic,plan);
  const piece = id => objects.find(o => o.diorama?.flow?.id === id)?.diorama.flow;
  const open = new Set();
  const legs = [], holds = [];
  const stateObjects = () => flowStateObjects(objects, { open, doors: true, bridges: false });
  let at = result.report.playStart;
  const goalP = flow.target || plan.anchors.goal;
  // required steps first (keys and switches before doors), then the ways back
  const main=s=>['key','gate','sequence','timed','pressure'].includes(s.kind);
  const ordered = [...flow.steps.filter(main), ...flow.steps.filter(s=>!main(s))];
  for (const s of ordered) {
    const opener = piece(`${s.id}:${s.opener.role}`);
    const target = s.door ? piece(`${s.id}:door`) : piece(`${s.id}:bridge`);
    // the door holds: with it shut, the place it keeps is not reached (required doors only)
    if (s.door && !s.oneWay && plan.mode !== 'fps') {
      const behind = s.target?.p || goalP;
      const r = walkLeg(stateObjects(), at, behind, `${s.id} 閉じた扉の向こう`);
      holds.push({ step: s.id, held: !r.ok || !!r.jump, ...r });
    }
    for(const op of s.controls?.map(c=>piece(c.id))||[opener]){
      legs.push(walkLeg(stateObjects(), at, op.p, `${s.id} ${op.name||op.role}（${s.opener.place}）`));
      at=op.p;open.add(op.id);
    }
    open.add(target.id);
    if (s.door && !s.oneWay && plan.mode !== 'fps') {
      legs.push(walkLeg(stateObjects(), at, s.target?.p || goalP, `${s.id} 開いた扉を通って${s.target ? '宝箱' : 'ゴール'}へ`));
      at = s.target?.p || goalP;
    } else if (s.bridge) {
      // over the bridge from its far end to its near end
      legs.push(walkLeg(stateObjects(), s.bridge.a, s.bridge.b, `${s.id} 橋を渡る`));
      at = s.bridge.b;
    } else if (s.door) {
      // through the opened door: from 2 m before it to 2 m beyond it
      const d = target.p, c = objects.find(o => o.diorama?.flow?.id === target.id).diorama.colliders.find(x => x.a !== undefined);
      const ry = c.ry, dx = -Math.sin(ry), dz = -Math.cos(ry);
      legs.push(walkLeg(stateObjects(), [d[0] - dx * 2, d[1], d[2] - dz * 2], [d[0] + dx * 2, d[1], d[2] + dz * 2], `${s.id} 開いた扉を通る`));
    }
  }
  if (!flow.target && plan.mode !== 'fps') legs.push(walkLeg(stateObjects(), at, goalP, '最後にゴールへ'));
  const ok = legs.every(l => l.ok) && holds.every(h => h.held);
  return { legs, holds, ok };
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop())) {
  const cases = process.env.FLOW_CASES ? JSON.parse(process.env.FLOW_CASES) : FLOW_WALK_CASES;
  const out = [];
  for (const [text, mode, seed, vary] of cases) {
    const r = generateDiorama({ text, mode, seed, vary: vary || 0 });
    const w = await walkFlow(r);
    out.push({ text, mode, seed, vary: vary || 0, layout: r.report.layout, line: r.report.flow?.line || '', checks: r.report.checks.filter(c => c.id.startsWith('flow')).map(c => `${c.id}:${c.ok}`).join(','), ...w });
    console.log(`${w.ok ? 'OK ' : 'NG '} ${text} (${mode}, ${seed}) ${r.report.flow?.line || '(流れなし)'}`);
    for (const l of w.legs) console.log(`   ${l.ok ? '✓' : '×'} ${l.name}${l.jump ? '（ジャンプ）' : l.seconds !== undefined ? ` ${l.seconds}秒` : ''}${l.ok ? '' : ` ${l.why || l.left + 'm'}`}`);
    for (const h of w.holds) console.log(`   ${h.held ? '✓' : '×'} 閉じた扉で止まる（${h.ok ? '向こうへ行けてしまう' : '行けない'}）`);
  }
  if (process.env.OUT) fs.writeFileSync(process.env.OUT, JSON.stringify(out, null, 1));
}
