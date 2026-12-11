// Place words on the presses (2026-11-22, docs chapter 46, stage 0): for each request that names a place (港・倉庫・駅・
// 市場・学校・墓地… src/diorama/placeWords.js), among the 75 of chapter 44 (tools/diorama_skeleton_prompts.mjs) and the 74
// of chapter 42 (tools/diorama_expand1..4_prompts.mjs), the first build and four presses of 「別の配置で作る」 (the seeds
// the editor steps, vary = press, as tools/diorama_skeleton_eval.mjs PRESSES=1), with the local reading (0 AI calls).
// For each build and place: is the place shown (any of its marks among the stage's tags, src/diorama/tags.js stageTags:
// the pieces' tags and the map type's own, as the request check reads them)? A request "loses its place on a press"
// when the first build shows a place and a press does not. Also the table of how a place word reaches the parts today
// (the world's group, the skeleton's roles).
//   node tools/diorama_place_eval.mjs   OUT=output/place-2026-11-22/before   IDS=sp19,e01
import fs from 'node:fs';
import path from 'node:path';
import { PLACE_PROMPTS } from './diorama_place_prompts.mjs';
import { generateDiorama } from '../src/diorama/generate.js';
import { stageTags } from '../src/diorama/tags.js';
import { PLACES, placesIn, placeShown } from '../src/diorama/placeWords.js';
import { measuringSeed, editorSeed } from '../src/diorama/seeds.js';
import { THEMES } from '../src/diorama/themes.js';
import { worldGroup, GROUP_NAMES } from '../src/diorama/plans/assembledDress.js';

const out = path.resolve(process.env.OUT || 'output/place-2026-11-22/eval');
fs.mkdirSync(out, { recursive: true });
const ids = process.env.IDS ? new Set(process.env.IDS.split(',')) : null;
const list = PLACE_PROMPTS.filter(p => !ids || ids.has(p.id));
const pressSeeds = () => { const s = [measuringSeed(0)]; for (let i = 1; i < 5; i++) s.push(editorSeed({ variation: true, previousSeed: s[i - 1] })); return s; };

const rows = [];
for (const p of list) {
  const places = placesIn(p.text);
  const builds = pressSeeds().map((seed, i) => {
    const t = Date.now();
    const r = generateDiorama({ text: p.text, mode: p.intent, seed, ...(i ? { vary: i } : {}) });
    const tags = stageTags(r.objects, r.report.layout, r.report.themeId);
    const theme = THEMES[r.report.themeId] && { ...THEMES[r.report.themeId], id: r.report.themeId };
    return {
      i, layout: r.report.layout, build: r.report.build?.kind, ms: Date.now() - t,
      checks: r.report.checks.every(c => c.ok), repairs: r.report.repairs.length,
      theme: theme?.id || r.report.themeId, group: theme ? GROUP_NAMES[worldGroup(theme)] : '',
      shown: Object.fromEntries(places.map(q => [q.id, placeShown(q.id, tags)])),
    };
  });
  const lost = places.filter(q => builds[0].shown[q.id] && builds.slice(1).some(b => !b.shown[q.id])).map(q => q.id);
  const never = places.filter(q => builds.every(b => !b.shown[q.id])).map(q => q.id);
  const row = { id: p.id, set: p.set, mode: p.intent, text: p.text, places: places.map(q => q.id), words: places.map(q => q.word), theme: builds[0].theme, group: builds[0].group, builds, lost, never };
  rows.push(row);
  console.log(p.id, p.intent, places.map(q => q.id).join(','), builds.map(b => `${b.build === 'assembled' ? 'A' : 'T'}:${places.map(q => (b.shown[q.id] ? '○' : '×')).join('')}`).join(' '), lost.length ? `LOST ${lost}` : '');
}
const lostRows = rows.filter(r => r.lost.length);
const mark = b => (b.build === 'assembled' ? '組' : '型');
const summary = {
  requests: rows.length,
  lost: lostRows.length,
  lostByMode: Object.fromEntries(['free', 'fps', 'athletic'].map(m => [m, `${lostRows.filter(r => r.mode === m).length}/${rows.filter(r => r.mode === m).length}`])),
  lostPresses: rows.reduce((n, r) => n + r.builds.slice(1).filter(b => r.lost.some(q => !b.shown[q])).length, 0),
  shownAll: rows.filter(r => r.places.every(q => r.builds.every(b => b.shown[q]))).length,
  never: rows.filter(r => r.never.length).length,
  checks: `${rows.flatMap(r => r.builds).filter(b => b.checks).length}/${rows.length * 5}`,
  repairs: rows.flatMap(r => r.builds).reduce((n, b) => n + b.repairs, 0),
  msMax: Math.max(...rows.flatMap(r => r.builds.map(b => b.ms))),
};
fs.writeFileSync(path.join(out, 'place.json'), JSON.stringify({ summary, rows }, null, 1));
const md = [
  `# 場所の言葉と押す1〜4（${new Date().toISOString().slice(0, 16)}）`, '',
  `依頼 ${summary.requests}件、押すと場所らしさが消える **${summary.lost}件**（自由・FPS・アスレチック ${Object.values(summary.lostByMode).join('・')}）、消えた押す ${summary.lostPresses}回、5回とも場所あり ${summary.shownAll}件、5回とも場所なし ${summary.never}件、検査 ${summary.checks}、補修 ${summary.repairs}、最長 ${summary.msMax}ms`, '',
  '| id | 依頼 | 場所 | 世界（群） | 最初 | 押す1 | 押す2 | 押す3 | 押す4 | 消える |',
  '|---|---|---|---|---|---|---|---|---|---|',
  ...rows.map(r => `| ${r.id} | ${r.text} | ${r.places.map(q => PLACES[q].name).join('・')} | ${r.theme}（${r.group}） | ${r.builds.map(b => `${mark(b)} ${r.places.map(q => (b.shown[q] ? '○' : '×')).join('')}`).join(' | ')} | ${r.lost.map(q => PLACES[q].name).join('・') || ''} |`),
  '', '○＝その場所の印（タグ）が部品にある、×＝ない。型＝型で作った、組＝組み立てた骨格。',
].join('\n');
fs.writeFileSync(path.join(out, 'place.md'), md);
console.log(JSON.stringify(summary));
