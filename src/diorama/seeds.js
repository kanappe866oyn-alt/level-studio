// (2026-11-18, docs chapter 44, stage 1) The seed of a first build. Before, a first build had no seed of its own: the
// seed came from the sentence (interpret.js), so the same sentence always gave the same stage. Now the editor gives
// every first build a fresh seed; the seed is kept in the report and in the saved stage, so opening it again, a saved
// stage, the catalog (its entries carry their seed) and the tests (they pass none, so the sentence still decides)
// rebuild exactly as before.
import { hashString } from './rng.js';

// a fresh seed (1 .. 2^31 - 2), from the browser's random numbers when it has them
export function newSeed() {
  const a = new Uint32Array(1);
  if (globalThis.crypto?.getRandomValues) globalThis.crypto.getRandomValues(a);
  else a[0] = Math.floor(Math.random() * 4294967296);
  return (a[0] % 2147483646) + 1;
}

// the seeds the measuring tools use in place of the editor's fresh ones (FIVE=1 in tools/diorama_skeleton_eval.mjs):
// fixed, so a measurement can be repeated, and unrelated to the sentence, like the editor's
export function measuringSeed(i) {
  return (hashString(`first-build|${i}`) % 2147483646) + 1;
}

// the seed for a build in the editor: a press of 「別の配置で作る」 steps from the last seed, a seed given (the type or
// world switched on the card, a saved stage) is kept, and a first build gets a fresh one. Tools that need the old
// sentence seed set window.levelStudioDev.sentenceSeed.
export function editorSeed({ variation, previousSeed, fixedSeed, sentenceSeed = false }) {
  if (variation) return ((previousSeed ?? fixedSeed ?? Date.now()) * 7919 + 104729) % 2147483647;
  if (Number.isFinite(fixedSeed)) return fixedSeed;
  return sentenceSeed ? undefined : newSeed();
}
