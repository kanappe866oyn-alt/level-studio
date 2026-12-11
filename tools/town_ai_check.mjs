// (2026-12-07, docs chapter 62 stage 0) Can the real AI write the order form's fields of chapters 60-62: the floor plan
// (contents.floorplan), the building's kind and storeys (contents.building / floors), and the whole town (town: areas,
// links, size)? One call per sentence (the other model only when the first is busy), temperature 0, no time limit of the
// editor (the time is recorded and compared with the editor's 8 s). The key is read from .env and never printed.
//   node tools/town_ai_check.mjs            (DRY=1: the local reading only, no call; OUT=output/town-2026-12-07/ai-stage0.json)
import fs from 'node:fs';
import path from 'node:path';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { requestBlueprint, BLUEPRINT_TIMEOUT_MS } from '../src/diorama/ai.js';
import { readTownLocal } from '../src/diorama/town.js';
import { extractContentsLocal } from '../src/diorama/contents.js';
import { askedFloors } from '../src/diorama/floors.js';
import { buildingOf } from '../src/diorama/floorGraph.js';
import { DEFAULT_CLOUD_MODEL } from '../src/core/modelProfiles.js';

export const TOWN_AI_CASES = [
  // [sentence, what the form should say]
  ['駅前の商店街と住宅地と学校と港と裏山がある、大きな町全体を歩いて回りたい', { whole: true, scale: 'city', areas: 5 }],
  ['港と砂浜と灯台の岬と小さな村がある島全体を探検したい', { whole: true, island: true, areas: 4 }],
  ['お城と城下町と神社と田んぼのある村をまるごと歩く', { whole: true, scale: 'village', areas: 4 }],
  ['坂の上の学校から石段を下りて港まで、海辺の町じゅうを歩き回る', { whole: true, areas: 2 }],
  ['3階建ての病院の中を見て回る', { whole: false, building: 'hospital', floors: 3, floorplan: true }],
  ['駅の中を歩いて見て回る', { whole: false, building: 'station', floorplan: true }],
  ['古い教会の中を探検したい', { whole: false, building: 'church', floorplan: true }],
  ['宇宙ステーションの中で撃ち合うチーム戦', { whole: false, building: 'spacebase', floorplan: true }],
];

const OUT = process.env.OUT || 'output/town-2026-12-07/ai-stage0.json';
const dry = !!process.env.DRY;
const envKey = () => {
  if (process.env.GEMINI_API_KEY) return process.env.GEMINI_API_KEY;
  try { return (fs.readFileSync('.env', 'utf8').match(/^VITE_GEMINI_API_KEY=(.+)$/m)?.[1] || '').trim().replace(/^['"]|['"]$/g, ''); } catch { return ''; }
};
const apiKey = dry ? '' : envKey();
if (!dry && !apiKey) { console.error('no key'); process.exit(1); }
const model = process.env.MODEL || DEFAULT_CLOUD_MODEL;
const rows = [];
let calls = 0;
for (const [text, want] of TOWN_AI_CASES) {
  const lt = readTownLocal(text), lc = extractContentsLocal(text);
  const local = { whole: lt.whole, scale: lt.scale, island: lt.island, areas: lt.areas.map(a => `${a.name}:${a.kind}`), building: buildingOf(text, lc, true), floors: askedFloors(text) };
  const row = { text, want, local };
  if (!dry) {
    const started = Date.now();
    try {
      // one call; the other model only if the first is busy (no hedge: firstTryMs = the whole limit)
      const bp = await requestBlueprint({ GoogleGenerativeAI, apiKey, model, text, mode: 'auto', timeoutMs: 40000, firstTryMs: 40000, temperature: 0, onCall: () => calls++ });
      row.ms = Date.now() - started;
      row.readBy = bp.readBy;
      const c = bp.contents || {}, t = bp.town || null;
      row.ai = { mode: bp.mode, layout: bp.layout, building: c.building || null, floors: c.floors || 0, floorplanRooms: c.floorplan?.rooms?.length || 0, floorplanLinks: c.floorplan?.links?.length || 0,
        town: t ? { whole: t.whole, scale: t.scale, island: t.island, areas: t.areas.map(a => `${a.name}:${a.kind}:${a.height}`), links: t.links.map(l => `${l.from}-${l.to}:${l.by}`) } : null };
      const a = row.ai, w = want;
      row.missing = [
        ...(w.whole !== undefined && (a.town?.whole ?? false) !== w.whole ? ['town.whole'] : []),
        ...(w.scale && a.town?.scale !== w.scale ? ['town.scale'] : []),
        ...(w.island && !a.town?.island ? ['town.island'] : []),
        ...(w.areas && (a.town?.areas.length || 0) < w.areas ? ['town.areas'] : []),
        ...(w.whole && !(a.town?.links.length) ? ['town.links'] : []),
        ...(w.building && a.building !== w.building ? ['building'] : []),
        ...(w.floors && a.floors !== w.floors ? ['floors'] : []),
        ...(w.floorplan && a.floorplanRooms < 4 ? ['floorplan'] : []),
      ];
      row.overEditorLimit = row.ms > BLUEPRINT_TIMEOUT_MS;
    } catch (e) {
      row.ms = Date.now() - started;
      row.error = String(e.message || e).replace(apiKey, '***').slice(0, 200);
    }
  }
  rows.push(row);
  console.log(JSON.stringify({ text: text.slice(0, 20), ms: row.ms, missing: row.missing, error: row.error, local: row.local, ai: row.ai?.town?.areas || row.ai?.building }));
}
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify({ model, calls, dry, rows }, null, 1));
console.log('calls', calls, '->', OUT);
