// (2026-11-26, docs chapter 51) reproduce the fourth recheck's findings (AI 0 calls: saved readings only)
//   node tools/fix51_repro.mjs house|modes|a4|bedroom|roof|start|all   (OUT=file writes the lines)
import fs from 'node:fs';
import { generateDiorama, fidelityScore } from '../src/diorama/generate.js';
import { editorSeed } from '../src/diorama/seeds.js';
import { createSpatialWorld } from '../src/core/spatialGeometry.js';
import { resolvePlayStart } from '../src/core/playStart.js';
import { clearAhead, sightAhead } from '../src/diorama/startView.js';

const which = process.argv[2] || 'all';
const out = [];
const log = (...a) => { const s = a.map(x => (typeof x === 'string' ? x : JSON.stringify(x))).join(' '); out.push(s); console.log(s); };

// the editor's way of pressing 「別の配置で作る」 (as tools/fix50_repro.mjs)
export function presses({ text, mode, blueprint, seed, n = 4 }) {
  const first = generateDiorama({ text, mode, seed, ...(blueprint ? { blueprint } : {}) });
  const list = [first];
  let s = first.report.seed;
  for (let v = 1; v <= n; v++) {
    s = editorSeed({ variation: true, previousSeed: s });
    list.push(generateDiorama({ text, mode, seed: s, vary: v, ...(blueprint ? { blueprint } : {}), keepMet: fidelityScore(first.report), firstLayout: first.report.layout, firstStage: { objects: first.objects, plan: first.plan } }));
  }
  return list;
}
const fid = r => `${r.report.fidelity?.met ?? '-'}/${r.report.fidelity?.total ?? '-'}`;

// --- 1. the house sentences: outside (manor) or inside (mansion), and does the headline say the same
export const HOUSE_SET = [
  // ch.50's set (tools/fix50_repro.mjs HOUSE_SET)
  ['外観', '森の中の古い洋館'], ['外観', '湖のほとりの中くらいのお屋敷'], ['外観', '丘の上の古いお屋敷'], ['外観', 'お屋敷の外観と庭を見て、玄関から入る'],
  ['屋内', '古いお屋敷の中を、部屋をめぐって探索する'], ['屋内', '洋館の中を探索するホラー'], ['屋内', '古いお屋敷を探索'],
  ['外観', '霧の中に建つ洋館'], ['外観', '雪の中のお屋敷'], ['外観', '街の中心にある大きな洋館'], ['外観', '夜の洋館'], ['外観', 'バラ園のあるお屋敷'],
  ['外観', '山の中腹に建つ古い洋館と庭'], ['外観', '森の奥の洋館の庭を歩く'],
  ['屋内', '洋館に入って中を歩き回る'], ['屋内', 'お屋敷の部屋を巡る'], ['屋内', '洋館の館内を探検する'], ['屋内', '屋敷の内部を歩く'], ['屋内', '森の中の洋館の中を探索する'],
  // the reviewer's n1-n12 (m1-m5 are above)
  ['外観', '湖のほとりに建つお屋敷'], ['屋内', 'お屋敷内を歩き回る'], ['屋内', '洋館の大広間でパーティー'], ['外観', '古い洋館に忍び込む'],
  ['屋内', '洋館の2階の寝室を調べる'], ['外観', 'バラの庭がある白いお屋敷'], ['屋内', '幽霊屋敷を探検する'], ['屋内', 'お屋敷のなかを歩く'],
  ['屋内', '夜の洋館の廊下を歩く'], ['外観', '大きなお屋敷に住んでみたい'], ['外観', '山の中のお屋敷を訪ねる'],
  // (2026-11-26, docs chapter 51) other wordings: the 「〜内」 words, the rooms after the house word, and outside places
  ['屋内', '洋館内を探す'], ['屋内', '邸内を歩く古いお屋敷'], ['屋内', 'お屋敷の書斎で手がかりを探す'], ['屋内', '洋館の食堂で晩餐会'],
  ['屋内', 'お屋敷の階段を上って屋根裏へ'], ['屋内', '洋館の地下室に降りる'], ['屋内', 'お屋敷の広間と台所'], ['屋内', '古い洋館の二階を歩く'],
  ['外観', '庭のあるお屋敷'], ['外観', '森の中の洋館'], ['外観', '洋館の前の広場で待ち合わせ'], ['外観', 'お屋敷の門から庭を眺める'],
  ['外観', '洋館の屋根と塔が見える丘'], ['外観', '海辺の白い洋館'],
];
export const houseGot = r => (r.layout === 'manor' ? '外観' : r.layout === 'mansion' ? '屋内' : r.layout);
// the headline and the picture agree: an inside headline (中・内・a room) over the inside, and none over the outside
const INSIDE_HEAD = /(屋敷|洋館|館|邸)(の中|内|の([0-9０-９一二三]階|大?広間|廊下|寝室|書斎|食堂|台所|階段|地下|屋根裏))/;
function house() {
  log('## house');
  let wrong = 0, headWrong = 0;
  for (const [want, text] of HOUSE_SET) {
    const r = generateDiorama({ text, mode: 'free', seed: 11 }).report;
    const got = houseGot(r);
    const headOk = got === '屋内' ? true : !INSIDE_HEAD.test(r.title || '');
    if (got !== want) wrong++;
    if (!headOk) headWrong++;
    log(JSON.stringify({ text, want, got, title: r.title, theme: r.themeId, ok: got === want, headOk, fid: fid({ report: r }), rooms: r.fidelity?.items?.filter(i => /room|部屋/.test(i.kind || '')).map(i => `${i.label || i.value}:${i.status}`) }));
  }
  log(JSON.stringify({ house: HOUSE_SET.length, wrong, headWrong }));
}

// --- 2. the house sentences outside the free mode, and their presses (the main subject kept?)
export const MODE_SET = [['fps', '洋館で撃ち合う'], ['fps', 'お屋敷の中で銃撃戦'], ['athletic', 'お屋敷の屋根に登る'], ['athletic', 'お屋敷の屋根に登るアスレチック'], ['athletic', '洋館の中を跳んで進む'], ['athletic', '洋館の庭を駆け抜けるアスレチック']];
const keepsHouse = r => /屋敷|洋館|館/.test(r.report.title || '') || /mansion|manor|rooms|tower/.test(r.report.layout || '');
function modes() {
  log('## modes');
  for (const [mode, text] of MODE_SET) for (const seed of [11, 22]) {
    const list = presses({ text, mode, seed, n: 3 });
    log(JSON.stringify({ mode, text, seed, layouts: list.map(r => r.report.layout), titles: list.map(r => r.report.title), theme: list.map(r => r.report.themeId), house: list.map(r => (r.objects.some(o => o.name === '洋館') || r.report.contents?.placed?.some(p => p.what === 'centerpiece' && p.item === 'manor' && p.placed) ? 1 : 0)), how: list.map(r => r.report.contents?.placed?.find(p => p.what === 'centerpiece')?.how || '-'), keeps: list.map(r => (keepsHouse(r) ? 1 : 0)), checks: list.map(r => `${r.report.checks.filter(c => c.ok).length}/${r.report.checks.length}`) }));
  }
}

// --- 3. a4 (学校, the AI reading saved in ch.48's ai-wait): the type and the fidelity of the first build and presses
function a4() {
  log('## a4');
  const ai = JSON.parse(fs.readFileSync('output/recheck-2026-11-24/ai-wait/blueprints.json', 'utf8'));
  const bp = ai['a4@gemini-3.5-flash-lite'];
  for (const seed of [11, 22, 33]) {
    const list = presses({ text: '学校の校舎と校庭で、2チームが旗を取り合う対戦', mode: 'fps', blueprint: bp, seed, n: 2 });
    log(JSON.stringify({ seed, layouts: list.map(r => r.report.layout), fid: list.map(fid), items: list[0].report.fidelity?.items?.map(i => `${i.label || i.value}:${i.status}`), yard: list.map(r => r.objects.filter(o => /校庭|グラウンド|運動場/.test(o.name || '')).length) }));
  }
}

// --- 4. 「洋館の2階の寝室を調べる」: is a room called 寝室 built, and is the upper floor said
function bedroom() {
  log('## bedroom');
  for (const text of ['洋館の2階の寝室を調べる', 'お屋敷の書斎で手がかりを探す', '洋館の食堂で晩餐会', '洋館の大広間でパーティー']) for (const seed of [11, 22]) {
    const r = generateDiorama({ text, mode: 'free', seed });
    const names = [...new Set(r.objects.map(o => o.name).filter(n => /寝室|書斎|食堂|広間|2階|二階|階段/.test(n || '')))];
    log(JSON.stringify({ text, seed, layout: r.report.layout, fid: fid(r), items: r.report.fidelity?.items?.map(i => `${i.label || i.value}:${i.status}`), names, notes: (r.report.notices || r.report.notes || []).map(n => (typeof n === 'string' ? n : n.text)).filter(Boolean).slice(0, 4) }));
  }
}

// --- 5. the manor's roof and walls: their colours against the world's (森 → green roof)
function roof() {
  log('## roof');
  const hex = c => (typeof c === 'string' ? c : null);
  const green = c => { const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(c || ''); if (!m) return null; const [r, g, b] = m.slice(1).map(v => parseInt(v, 16)); return g > r + 12 && g > b + 12; };
  for (const text of ['森の中の古い洋館', '森の中の洋館', '丘の上の古いお屋敷', 'お屋敷の外観と庭を見て、玄関から入る', '海辺の白い洋館', '雪の中のお屋敷', 'お菓子の国のお屋敷']) for (const seed of [11, 22]) {
    const r = generateDiorama({ text, mode: 'free', seed });
    const house = r.objects.find(o => o.name === '洋館');
    if (!house) { log(JSON.stringify({ text, seed, layout: r.report.layout })); continue; }
    const parts = house.diorama?.parts || [];
    const roofs = [...new Set(parts.filter(p => ['gable', 'cone'].includes(p.g)).map(p => hex(p.c)))];
    const walls = [...new Set(parts.filter(p => p.g === 'box' && p.s[1] > 5).map(p => hex(p.c)))].slice(0, 3);
    log(JSON.stringify({ text, seed, theme: r.report.themeId, roofs, roofGreen: roofs.some(green), walls }));
  }
}

// --- 6. the start: metres walkable and metres seen at eye height straight ahead (the snow station's seed 66)
export const START_SET = [
  ['fps', '雪に埋もれた山あいの駅で、線路をはさんで撃ち合うチーム戦', [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 66, 77]],
  ['athletic', 'お菓子の国のアスレチック', [11, 22, 33]], ['free', '古いお屋敷の中を、部屋をめぐって探索する', [11, 22, 33]],
  ['fps', '港の倉庫街で銃撃戦', [11, 22, 33]], ['fps', '学校の校舎と校庭で、2チームが旗を取り合う対戦', [11, 22, 33]],
];
export function startAhead(r) {
  const world = createSpatialWorld(r.objects);
  const feet = resolvePlayStart(r.objects, world, r.report.playStart);
  const look = r.report.playLookAt;
  const dx = look[0] - feet[0], dz = look[2] - feet[2], n = Math.hypot(dx, dz) || 1;
  const dir = [dx / n, dz / n];
  return { walk: clearAhead(world, feet, dir), sight: sightAhead(world, feet, dir), turned: r.report.startView?.turned ?? null };
}
function start() {
  log('## start');
  let short = 0, all = 0;
  for (const [mode, text, seeds] of START_SET) for (const seed of seeds) {
    const r = generateDiorama({ text, mode, seed });
    const a = startAhead(r);
    all++; if (a.walk < 3 || a.sight < 3) short++;
    log(JSON.stringify({ mode, text: text.slice(0, 14), seed, ...a }));
  }
  log(JSON.stringify({ starts: all, under3m: short }));
}

if (process.argv[1]?.endsWith('fix51_repro.mjs')) {
  const allFns = { house, modes, a4, bedroom, roof, start };
  for (const [k, f] of Object.entries(allFns)) if (which === 'all' || which === k) f();
  if (process.env.OUT) fs.writeFileSync(process.env.OUT, out.join('\n') + '\n');
}
