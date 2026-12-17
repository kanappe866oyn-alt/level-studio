// Offline, isolated, time-bounded walk audits. Output is append-only JSONL.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const self = fileURLToPath(import.meta.url);
export const WALK_CASES73 = {
  free: ['湖のほとりの小さな村を散歩する', '病院の地下を探検する', '最初に学校の中を歩く', '洞窟を探検して、奥まで行くと近道が開く', '港と砂浜と灯台の岬と裏山がある小さな島をまるごと', 'くし形の市場と路地を散策する', '二つの輪がつながる庭園を歩く', '階段状の通りの町を散策する', '扇形の公園を歩く', '分かれた枝道の森を探索する'],
  fps: ['廃工場で撃ち合う', '学校の中で撃ち合うチーム戦', '爆弾を仕掛ける二か所を守る市街戦', '中央の高台を取り合う対戦', '谷の尾根から狙撃する', 'くし形の倉庫街で撃ち合う', '二つの輪の基地でチーム戦', '階段状の通りで対戦する', '扇形の基地で撃ち合う', '枝道のある森の対戦マップ'],
  athletic: ['周回コースのアスレチック', 'いろんな仕掛けを進むアスレチック', 'S字のジャンプコース', '二つの輪のアスレチック', '階段状に進むアスレチック', '外から内へ折り返すアスレチック', '平均台と踏み石を渡るコース', '雪山の氷のアスレチック', '塔を登るアスレチック', 'スイッチで橋を出すらせんのアスレチック'],
};
export async function evaluate73(request) {
  const [{ generateDiorama }, { walkRooms }, { walkFlow }, { flowStateObjects }, { flowAsked }] = await Promise.all([
    import('../src/diorama/generate.js'), import('./diorama_room_walk.mjs'), import('./flow_walk.mjs'), import('../src/diorama/flow.js'), import('../src/diorama/flow.js'),
  ]);
  const t = performance.now(), r = generateDiorama(request), generatedMs = performance.now() - t;
  const open = new Set(r.objects.flatMap(o => o.diorama?.flow?.id ? [o.diorama.flow.id] : []));
  const objects = flowStateObjects(r.objects, { open, doors: true, bridges: false });
  const rooms = walkRooms({ ...r, objects });
  const flow = r.plan.flow ? await walkFlow(r) : null;
  // Obstacle crossings use the reachable final flow state. The separate
  // walkFlow run below proves how each door is unlocked from its shut state.
  const indoor=r.report.mode==='athletic'&&['rooms','factory','indoor_stairs'].includes(r.report.layout);
  const {walkNavSection,walkSections73}=await import('./athletic_walk73.mjs');
  const sections=r.report.layout==='indoor_stairs'?rooms.slice(1).map((row,i)=>({id:r.plan.districts[i+1].id,...row,method:'actual walk through stair landings'})):indoor?r.plan.districts.slice(1).map(d=>({id:d.id||d.name,...walkNavSection(objects,{connect:true,indoor:true,...(r.report.layout==='factory'?{powered:true}:{}),p0:[r.report.playStart[0],r.report.playStart[2]],p1:[d.p[0],d.p[2]],h0:r.report.playStart[1],h1:d.p[1]})})):r.report.mode==='athletic'?walkSections73({...r,objects}):[];
  if(r.report.layout==='factory')for(let pass=0;pass<2;pass++)for(let i=0;i<sections.length;i++)if(!sections[i].ok){const d=r.plan.districts[i+1];for(let j=0;j<sections.length;j++)if(sections[j].ok){const start=r.plan.districts[j+1].p,q=walkNavSection(objects,{connect:true,indoor:true,powered:true,p0:[start[0],start[2]],p1:[d.p[0],d.p[2]],h0:start[1],h1:d.p[1]});if(q.ok){sections[i]={id:d.id,...q,via:r.plan.districts[j+1].id};break;}}}
  const connections=indoor?{ok:sections.every(s=>s.ok),places:r.plan.districts.length,reached:1+sections.filter(s=>s.ok).length,entries:sections.length,method:'actual indoor jumps from start to each checkpoint and goal'}:r.report.mode==='athletic'?(await import('./athletic_connections73.mjs')).walkConnections73({...r,objects},sections):null;
  return { ...request, blueprint: request.blueprint ? true : undefined, mode: r.report.mode, layout: r.report.layout,
    checks: r.report.checks.filter(c => !c.ok), rooms: rooms.length, reached: rooms.filter(x => x.ok).length,
    missed: rooms.filter(x => !x.ok), sections, connections, flow, flowMissing: flowAsked(request, r.report.mode).filter(k => !r.report.flow?.steps?.some(s => s.kind === k || (k === 'bridge' && s.bridge))),
    basement: r.report.metrics.basement || 0, roof: !!r.report.metrics.roofDeck,
    title: r.report.title, story: r.report.story, layoutName: r.report.layoutName, contents: r.report.contents, course: r.report.course, assembly: r.report.assembly || (r.plan.variant?.shape ? {shape:r.plan.variant.shape} : null), playAreas:r.report.playAreas,
    fidelity: r.report.fidelity, generatedMs, totalMs: performance.now() - t };
}
if (process.argv[2] === 'worker') {
  const request = JSON.parse(process.argv[3]);
  console.log(JSON.stringify(await evaluate73(request)));
} else if (process.argv[1] && path.resolve(process.argv[1]) === self) {
  const group = process.argv[2] || 'ai', label = process.argv[3] || `${group}-${Date.now()}`;
  const n = Number(process.argv[4] || 30), dir = 'output/variety-2026-12-10/logs';
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `${label}.jsonl`);
  const fd = fs.openSync(file, 'wx');
  const fixtures = JSON.parse(fs.readFileSync('tests/fixtures/ai-readings73.json', 'utf8')).filter(a => !process.argv[5] || process.argv[5].split(',').includes(a.id));
  const cases = [];
  if (group === 'ai') for (const a of fixtures) for (const seed of (n === 8 ? [1, 3, 5, 7, 8, 11, 31, 2201] : Array.from({ length: n }, (_, i) => i + 1))) for (const side of ['ai', 'local']) cases.push({ id: a.id, side, text: a.text, mode: 'auto', seed, ...(side === 'ai' ? { blueprint: a.blueprint } : {}) });
  else if (group === 'lake') for (let seed = 1; seed <= n; seed++) for (let vary = 0; vary < 4; vary++) cases.push({ text: WALK_CASES73.free[0], mode: 'free', seed, vary });
  else for (const mode of (WALK_CASES73[group] ? [group] : Object.keys(WALK_CASES73))) for (const text of WALK_CASES73[mode].filter((_,i)=>!process.argv[5]||process.argv[5].split(',').includes(String(i)))) for (let seed = 1; seed <= n; seed++) cases.push({ text, mode, seed });
  let count = 0, bad = 0;
  for (const request of cases) {
    const row = await new Promise(resolve => {
      const child = spawn(process.execPath, [self, 'worker', JSON.stringify(request)], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
      let out = '', err = '';
      const timer = setTimeout(() => { child.kill(); resolve({ ...request, blueprint: !!request.blueprint, error: '120秒の上限を超えた' }); }, 120000);
      child.stdout.on('data', b => { out += b; }); child.stderr.on('data', b => { err += b; });
      child.on('exit', code => { clearTimeout(timer); try { resolve(JSON.parse(out)); } catch { resolve({ ...request, blueprint: !!request.blueprint, error: `exit ${code}: ${err.slice(0, 1000)}` }); } });
    });
    fs.writeSync(fd, JSON.stringify(row) + '\n'); count++;
    const failed = row.error || row.connections && !row.connections.ok || row.checks?.length || row.sections?.some(s=>!s.ok) || (row.mode !== 'athletic' && row.missed?.length) || row.flowMissing?.length || row.flow && !row.flow.ok;
    if (failed) { bad++; console.log(JSON.stringify({ count, id: request.id, seed: request.seed, mode: row.mode, layout: row.layout, vary: request.vary, checks: row.checks, sections: row.sections?.filter(s=>!s.ok), flowMissing: row.flowMissing, connections: row.connections, missed: row.missed, flow: row.flow, error: row.error })); }
    else if (count % 10 === 0) console.log(`${label}: ${count}/${cases.length}, failures ${bad}`);
  }
  fs.closeSync(fd); console.log(`${label}: finished ${count}, failures ${bad}`); process.exitCode=bad?1:0;
}
