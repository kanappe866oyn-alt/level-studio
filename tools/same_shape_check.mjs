// (2026-12-08, docs chapter 65) The same-shape check: a fixed set of sentences built with the local reading (no AI),
// and for each one a fingerprint of what came out: the title, the type, every object's name, place, size and turn,
// and the checks. Run once before a change and once after, then compare the two files:
//   OUT=output/recheck9-fixes-2026-12-08/same-before.json node tools/same_shape_check.mjs
//   OUT=output/recheck9-fixes-2026-12-08/same-after.json  node tools/same_shape_check.mjs
//   node tools/same_shape_check.mjs --compare before.json after.json
import fs from 'node:fs';
import { generateDiorama } from '../src/diorama/generate.js';
import { DIORAMA_EXAMPLES } from '../src/diorama/examples.js';

export const SAME_CASES = [
  ...Object.entries(DIORAMA_EXAMPLES).flatMap(([mode, list]) => list.map((text, i) => [text, mode, 100 + i])),
  ['お屋敷の中を探検する', 'free', 2101], ['学校の中を探検する', 'free', 2102], ['病院の中を探検する', 'free', 2103],
  ['お城の中を探検する', 'free', 2104], ['学校と校庭', 'free', 2105], ['丘の上のお屋敷と庭', 'free', 2106],
  ['学校の中で撃ち合うチーム戦', 'fps', 2107], ['オフィスビルの中を見て回る', 'free', 2113], ['旅館の中を探検する', 'free', 2114],
  ['病院の中で撃ち合う', 'fps', 2115], ['3階建ての学校の中を探検する', 'free', 2117],
  ['雪山の山小屋と凍った湖', 'free', 7], ['砂漠のオアシスとピラミッド', 'free', 8], ['海賊船の甲板で撃ち合う', 'fps', 9],
  ['港と砂浜と灯台の岬と裏山がある小さな島をまるごと', 'free', 2201],
  ['港と砂浜と灯台の岬と裏山がある小さな島をまるごと', 'free', 1912795489],
  ['駅前商店街と港と城と神社と学校がある大きな町をまるごと歩きたい', 'free', 7],
];

function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(16); }
const r3 = v => Array.isArray(v) ? v.map(x => Math.round(x * 1000) / 1000) : v;

export function fingerprint(r) {
  const objs = r.objects.map(o => [o.name, o.role, r3(o.pos), r3(o.size), r3(o.rot), o.color || '', o.diorama?.kind || ''].join('|'));
  const checks = (r.report.checks || []).map(c => `${c.id}:${c.ok}`).join(',');
  return { title: r.report.title, layout: r.report.layout, objects: r.objects.length, shape: hash(objs.join('\n')), checks, checksHash: hash(checks) };
}

if (process.argv[2] === '--compare') {
  const a = JSON.parse(fs.readFileSync(process.argv[3], 'utf8')), b = JSON.parse(fs.readFileSync(process.argv[4], 'utf8'));
  const diff = [];
  for (const x of a) {
    const y = b.find(v => v.text === x.text && v.mode === x.mode && v.seed === x.seed);
    if (!y) { diff.push({ text: x.text, seed: x.seed, why: 'missing' }); continue; }
    const why = ['title', 'layout', 'shape', 'checks'].filter(k => x[k] !== y[k]);
    if (why.length) diff.push({ text: x.text, mode: x.mode, seed: x.seed, why, before: Object.fromEntries(why.map(k => [k, x[k]])), after: Object.fromEntries(why.map(k => [k, y[k]])) });
  }
  console.log(JSON.stringify({ same: a.length - diff.length, all: a.length, diff }, null, 1));
} else if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop())) {
  const out = [];
  for (const [text, mode, seed] of SAME_CASES) {
    const t0 = Date.now();
    const r = generateDiorama({ text, mode, seed });
    out.push({ text, mode, seed, ...fingerprint(r), ms: Date.now() - t0 });
    console.log(`${out.length}/${SAME_CASES.length} ${text} (${mode}, ${seed}) ${r.report.layout} ${Date.now() - t0}ms`);
  }
  if (process.env.OUT) { fs.mkdirSync(process.env.OUT.replace(/[\\/][^\\/]+$/, ''), { recursive: true }); fs.writeFileSync(process.env.OUT, JSON.stringify(out, null, 1)); }
}
