// (2026-12-09, docs chapter 70, E) A build compared with the stages made before (novelty.js). The first build is made as
// before; only when it looks like a stage of the archive (same mode, SAME_STAGE or more alike) are other builds made
// (the same request with another seed, and with the next press numbers: another type drawn, another skeleton put
// together with the type's character, other places of the flow) and one in an empty cell, or the least alike, is kept.
// The request a kept build was made with (`made`: its seed and press number) is kept with the stage, so opening it again
// rebuilds the same stage. An empty archive changes nothing: the build is exactly generateDiorama's.
// A press of 「別の配置で作る」 is compared the same way (its request keeps its press number and what it must keep).
import { generateDiorama, fidelityScore } from './generate.js';
import { stageFingerprint, stageCell, nearestPast, chooseNovel, SAME_STAGE } from './novelty.js';

export const NOVEL_LIMIT_MS = 3000; // the time the other builds may take (one is always tried)
export const NOVEL_TRIES = 3;
export const CLEAR_DROP = 0.1;
const otherSeed = (seed, k) => ((Math.imul(seed | 0, 31) >>> 0) + k * 104723) % 2147483646 + 1;
// the other builds, in turn: the next press with another seed, another seed alone, the press after
const OTHER = [{ press: 1 }, { press: 0 }, { press: 2 }];

export function generateNovel(request = {}, archive = [], { limitMs = NOVEL_LIMIT_MS, tries = NOVEL_TRIES } = {}) {
  const started = Date.now();
  const first = generateDiorama(request);
  const mode = first.report.mode;
  const past = (archive || []).filter(e => e?.fp?.mode === mode);
  const look = result => {
    const fp = stageFingerprint(result);
    return { result, fp, cell: stageCell(fp), near: nearestPast(fp, past), ok: result.report.checks.every(c => c.ok), score: fidelityScore(result.report) };
  };
  const made = { seed: first.report.seed, ...(request.vary ? { vary: request.vary } : {}) };
  if (!past.length) { const one = look(first); first.report.novelty = { checked: 0, changed: false }; return { result: first, fp: one.fp, cell: one.cell, made }; }
  const firstC = look(first);
  if (firstC.near.sim < SAME_STAGE) {
    first.report.novelty = { checked: past.length, changed: false, before: firstC.near.sim };
    return { result: first, fp: firstC.fp, cell: firstC.cell, made };
  }
  const cands = [firstC];
  const seed = first.report.seed;
  // (2026-12-10, docs chapter 71) a slow build (a whole town or island: 2.4-3.2 s each, or a first build that took half
  // the limit) tries one other build only: with three the island took 5.0-9.6 s
  const firstMs = Date.now() - started;
  if (first.report.layout === 'town' || firstMs > limitMs / 2) tries = Math.min(tries, 1);
  // (2026-12-10, docs chapter 72) once a build with a press number kept less of the sentence than the first (a press is
  // another type: an assembled skeleton cannot be 「小さな」), the other tries are the same request with other seeds
  let pressLoses = false;
  for (let k = 1; k <= tries; k++) {
    // (one other build always; more only while they end within the limit)
    if (k > 1 && Date.now() - started > limitMs) break;
    const other = pressLoses ? OTHER[1] : OTHER[(k - 1) % OTHER.length];
    const made = { seed: otherSeed(seed, k), ...(other.press ? { vary: (request.vary || 0) + other.press } : {}) };
    const c = { ...look(generateDiorama({ ...request, ...made })), made };
    cands.push(c);
    if (other.press && c.score < firstC.score) pressLoses = true;
    if (c.ok && c.score >= firstC.score && c.near.sim < SAME_STAGE && !past.some(e => e.cell === c.cell)) break;
  }
  let best = chooseNovel(cands, past);
  // (2026-12-10, docs chapter 71) no other build came below the line (90% -> 88%): the first build is kept and the card
  // says nothing (a change that is still as alike is not one)
  // (2026-12-10, docs chapter 72) unless it is clearly less alike (CLEAR_DROP or more under the first build: the lakeside
  // village's other way round its lake, 87% -> 72%), which is a stage built another way
  if (best !== firstC && best.near.sim >= SAME_STAGE && best.near.sim > firstC.near.sim - CLEAR_DROP) best = firstC;
  const changed = best !== firstC;
  best.result.report.novelty = { checked: past.length, changed, tries: cands.length - 1, before: firstC.near.sim, after: best.near.sim, cell: best.cell, firstSeed: seed };
  return { result: best.result, fp: best.fp, cell: best.cell, made: best.made || made };
}
