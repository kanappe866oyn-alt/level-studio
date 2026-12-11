// Seeded random numbers: the same request and seed always rebuild the same stage.
export function hashString(text) {
  let h = 2166136261 >>> 0;
  for (const ch of String(text)) {
    h ^= ch.codePointAt(0);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

export function createRng(seed) {
  let a = (typeof seed === 'number' ? seed : hashString(seed)) >>> 0 || 1;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const rng = {
    next,
    range: (min, max) => min + (max - min) * next(),
    int: (min, max) => Math.floor(min + (max - min + 1) * next()),
    pick: list => list[Math.floor(next() * list.length)],
    chance: p => next() < p,
    shuffle: list => {
      const out = [...list];
      for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
      }
      return out;
    },
    fork: label => createRng((hashString(label) ^ Math.floor(next() * 4294967296)) >>> 0),
  };
  return rng;
}

// (stage 6, 2026-11-16) a layout choice for 「別の配置で作る」: the random number is drawn as rng.pick would (so the first
// build, vary 0, is exactly the old one and nothing after the call shifts); on a press (vary > 0) the option is taken by
// `step` (default: the press number), so successive presses go through the options in turn instead of by chance.
// Two-way choices pass different bits of the press number as `step`, so no two of five presses share them all.
export function pickVary(rng, list, vary = 0, step = vary, wider = null) {
  const v = rng.pick(list);
  if (!vary) return v;
  // `wider`: on a press, the options may go beyond the first build's (a larger bend, a longer reach)
  const options = [...new Set(wider || list)];
  return options[((step % options.length) + options.length) % options.length];
}
