// Numbers for a type (型の数値の調整): how large the island is, how long the course is, how hard it is, and the
// play time the request asks for, turned into the knobs a type understands. The AI chooses words or numbers in the
// blueprint's `tuning` field (never coordinates); without the AI the local reading's numbers and size words
// (requirements.js) are used. Nothing asked for = every knob at its old value, so the old maps are unchanged.
//
// Knobs:
//   courses (athletic, every course shape but the tower): course.scale (island and path, the obstacle modules keep
//     their real size), course.count (sections), course.maxUses, course.difficulty, course.checkpointEvery
//   free and FPS types: spread (generate.js spreadStage: the whole layout on the ground plane, heights unchanged)
//   the factory, the sky islands, the tiers and the tower course have no size knob: a request is reported as their limit
// What each value gives (play time, whether every check still passes) is measured by tools/build_tuning_table.mjs
// into tuningTable.js; values whose checks fail are never chosen.
import { COURSE_SHAPES } from './plans/course.js';
import { TUNING_TABLE } from './tuningTable.js';
import { extractRequirementsLocal } from './requirements.js';

export const COURSE_SCALES = [0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3];
export const SPREADS = [0.75, 0.875, 1, 1.125, 1.25, 1.375, 1.5];
const SIZE_STEP = { small: 0.75, large: 1.5 };

export const TUNING_SCHEMA = {
  type: 'object',
  properties: {
    size: { type: 'string', enum: ['auto', 'small', 'large'] },
    length: { type: 'string', enum: ['auto', 'short', 'long'] },
    difficulty: { type: 'string', enum: ['auto', 'easy', 'hard', 'restart'] },
    minutes: { type: 'number' },
    players: { type: 'number' },
  },
  required: ['size', 'length', 'difficulty', 'minutes', 'players'],
};
export function tuningPrompt() {
  return 'tuning: ステージの大きさ・長さ・難しさ・遊ぶ時間の数値（座標ではない）。size は small / large / auto（島の大きさ・マップの広さ）、length は short / long / auto（コースの長さ）、difficulty は easy / hard / restart（落ちたら最初から）/ auto、minutes は依頼にある遊ぶ時間の分（なければ 0）、players は1チームの人数（「5対5」なら5、なければ 0）。依頼に書かれていなければ auto や 0。';
}
export function readTuning(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const out = {};
  if (['small', 'large'].includes(raw.size)) out.size = raw.size;
  if (['short', 'long'].includes(raw.length)) out.length = raw.length;
  if (['easy', 'hard', 'restart'].includes(raw.difficulty)) out.difficulty = raw.difficulty;
  if (Number.isFinite(raw.minutes) && raw.minutes > 0) out.minutes = Math.min(600, Math.round(raw.minutes));
  if (Number.isFinite(raw.players) && raw.players > 0) out.players = Math.min(50, Math.round(raw.players));
  return out;
}

// what the request asks for: the AI's tuning field, filled from its requirements (or the local reading's)
export function tuningAsked(request = {}) {
  const ai = request.blueprint?.tuning || {};
  const local = extractRequirementsLocal(request.text || '');
  const reqs = Array.isArray(request.blueprint?.requirements) ? [...request.blueprint.requirements,...local.filter(r=>r.kind==='difficulty')] : local;
  const out = { ...ai };
  for (const r of reqs) {
    if (r.kind === 'time' && !out.minutes) out.minutes = Number(r.value);
    if (r.kind === 'size') {
      if ((r.value === 'small' || r.value === 'large') && !out.size) out.size = r.value;
      if ((r.value === 'short' || r.value === 'long') && !out.length) out.length = r.value;
      const m = r.value.match(/^(\d+)m$/);
      if (m && !out.metres) out.metres = Number(m[1]);
    }
    if (r.kind === 'players' && !out.players) {
      const vs = r.value.match(/^(\d+)v(\d+)$/), p = r.value.match(/^(\d+)p$/);
      if (vs) out.players = Math.max(Number(vs[1]), Number(vs[2]));
      else if (p) out.players = Math.ceil(Number(p[1]) / 2);
    }
    if (r.kind === 'difficulty' && !out.difficulty && ['easy', 'hard', 'restart'].includes(r.value)) out.difficulty = r.value;
  }
  return out;
}

// (stage 5, 2026-11-16) can this type follow what was asked? Used to choose the type when the request names no type
// but asks for a size, a length or a play time: bigger / longer / more minutes need a knob above 1 that passes, smaller /
// shorter one below 1 (a course can also drop sections).
export function canTune(mode, layoutId, asked = {}) {
  const grow = asked.size === 'large' || asked.length === 'long' || asked.minutes > 0 || asked.metres > 0 || (mode === 'fps' && asked.players > 5);
  const shrink = asked.size === 'small' || asked.length === 'short' || (mode === 'fps' && asked.players > 0 && asked.players < 5);
  if (!grow && !shrink) return true;
  if (mode === 'athletic') {
    const table = TUNING_TABLE.course?.[layoutId];
    if (!table || COURSE_SHAPES[layoutId]?.tower) return false;
    const ok = COURSE_SCALES.filter(s => table[s]?.ok);
    return (!grow || ok.some(s => s > 1)) && (!shrink || ok.some(s => s < 1) || asked.length === 'short');
  }
  // (2026-12-08, docs chapter 65) a town or island: small and large by its own size (村・町・大きな町)
  if (layoutId === 'town') return !!asked.size && !asked.length && !asked.minutes && !asked.metres && !(mode === 'fps' && asked.players);
  const range = TUNING_TABLE.spread?.[layoutId];
  if (!range) return false;
  return (!grow || range.max > 1) && (!shrink || range.min < 1);
}
const nearest = (list, v) => list.reduce((b, x) => (Math.abs(x - v) < Math.abs(b - v) ? x : b), list[0]);

// knobs for one build. `asked` from tuningAsked; `fixed` = knobs given directly (tools, tests) win over everything.
export function resolveTuning({ mode, layoutId, asked = {}, fixed = null }) {
  const out = { course: {}, spread: 1, asked, applied: {}, limits: [] };
  if (fixed) {
    if (fixed.course) out.course = { ...fixed.course };
    if (fixed.spread) out.spread = fixed.spread;
    out.applied = { ...fixed.course, ...(fixed.spread && fixed.spread !== 1 ? { spread: fixed.spread } : {}) };
    return out;
  }
  const wantsSize = asked.size || asked.length || asked.minutes || asked.metres || asked.players;
  if (mode === 'athletic') {
    const shape = COURSE_SHAPES[layoutId];
    const table = TUNING_TABLE.course?.[layoutId];
    if (!shape || shape.tower || !table) {
      if (wantsSize) out.limits.push({ kind: 'size', text: 'この型は大きさ・長さを変えられません' });
    } else {
      const ok = COURSE_SCALES.filter(s => table[s]?.ok);
      let scale = 1, count = null;
      if (asked.size) scale = SIZE_STEP[asked.size];
      if (asked.length === 'long') scale = Math.max(scale, 1.5);
      if (asked.length === 'short') count = 5;
      if (asked.metres && table[1]?.path) scale = nearest(ok, asked.metres / table[1].path);
      if (asked.minutes) {
        const target = asked.minutes * 60;
        out.targetSeconds = target;
        // the smallest island whose course comes near the time asked for; the largest one if none does
        const fit = ok.filter(s => s >= 1).find(s => table[s].seconds >= target * 0.9);
        scale = fit ?? Math.max(...ok);
        if (!fit) out.limits.push({ kind: 'time', text: 'この型の上限' });
        // shorter than the ordinary course: fewer sections on the ordinary island
        if (fit === 1 && table[1].seconds > target * 1.25) { count = Math.max(4, Math.round(table[1].sections * target / table[1].seconds)); }
      }
      if (!ok.includes(scale)) { const s2 = nearest(ok, scale); out.limits.push({ kind: 'size', bound: s2 < scale ? 'max' : 'min', text: s2 < scale ? 'この型で作れる大きさの上限' : 'この型で作れる小ささの下限' }); scale = s2; }
      if (scale !== 1) { out.course.scale = scale; out.course.count = 99; out.course.maxUses = scale > 1.5 ? 4 : 3; }
      if (count) out.course.count = count;
    }
    if (asked.difficulty === 'easy') Object.assign(out.course, { difficulty: 'easy', checkpointEvery: 2 });
    if (asked.difficulty === 'hard') Object.assign(out.course, { difficulty: 'hard', checkpointEvery: 5 });
    if (asked.difficulty === 'restart') out.course.checkpointEvery = 999;
  } else {
    const range = TUNING_TABLE.spread?.[layoutId];
    if (wantsSize && range) {
      let s = 1;
      if (asked.size) s = asked.size === 'small' ? 0.75 : 1.375;
      if (asked.length === 'long') s = Math.max(s, 1.375);
      if (asked.length === 'short') s = Math.min(s, 0.875);
      // FPS: the floor grows with the head count (the ordinary maps suit about 5 a side)
      if (mode === 'fps' && asked.players) s = nearest(SPREADS, Math.sqrt(asked.players / 5));
      if (mode === 'free' && asked.minutes && range.seconds) {
        const target = asked.minutes * 60;
        out.targetSeconds = target;
        const fit = SPREADS.filter(v => v >= 1 && v <= range.max).find(v => range.seconds[v] >= target * 0.9);
        s = fit ?? range.max;
        if (!fit) out.limits.push({ kind: 'time', text: 'この型の上限' });
      }
      const clamped = Math.min(range.max, Math.max(range.min, s));
      if (clamped !== s) out.limits.push({ kind: 'size', bound: s > clamped ? 'max' : 'min', text: s > clamped ? 'この型で作れる広さの上限' : 'この型で作れる狭さの下限' });
      out.spread = clamped;
    } else if (wantsSize && !range && mode !== 'athletic' && !(layoutId === 'town' && asked.size && !asked.length && !asked.minutes && !asked.metres)) out.limits.push({ kind: 'size', text: 'この型は広さを変えられません' });
    // (2026-12-08, docs chapter 65) a town or island takes 小さな／大きな through its own size (town.js townScaleWord)
  }
  out.applied = { ...out.course, ...(out.spread !== 1 ? { spread: out.spread } : {}) };
  return out;
}
