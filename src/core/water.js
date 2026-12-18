// Saved contract. Wade uses surface swimming; dive is implemented separately.
export const WATER_KINDS = { fall: '落ちる水', wade: '入れる水', dive: '潜る水' };
export const waterKind = value => Object.hasOwn(WATER_KINDS, value) ? value : 'fall';

// Same distinction as the established goo finish: keep lava, syrup and factory liquid colours.
export function liquidType(part = {}) {
  if (part.liquidType) return part.liquidType;
  if (part.role === 'water') return 'water';
  if (part.role === 'lava') return 'lava';
  if (part.m === 'water' || part.m === 'goo' || part.m === 'falls') {
    const c = part.c || '#336699', r = parseInt(c.slice(1, 3), 16), b = parseInt(c.slice(5, 7), 16);
    if (b < r) return part.tx === 'candy' || part.tx === 'toy' ? 'syrup' : 'lava';
    return part.tx === 'toy' || (part.m === 'goo' && ['panel','tech'].includes(part.tx)) ? 'goo' : 'water';
  }
  return part.role === 'pit' ? 'pit' : 'hazard';
}

export function fallNotice(kind) {
  return ({water:'水に落ちました',goo:'液体に落ちました',lava:'溶岩に落ちました',syrup:'シロップに落ちました',pit:'穴に落ちました'})[kind] || '危険な場所に触れました';
}

// One clock for future swimming; no breath limit or recovery rule.
export function createWaterViewState() {
  let submerged = false, seconds = 0;
  const ripple = { position: [0,0,0], elapsed: Infinity };
  return {
    ripple,
    disturb(position) { ripple.position = position; ripple.elapsed = 0; },
    setSubmerged(value) { submerged = !!value; if (!submerged) seconds = 0; },
    update(dt) { ripple.elapsed += Math.max(0,dt); if (submerged) seconds += Math.max(0, dt); return submerged; },
    get submerged() { return submerged; },
    get seconds() { return seconds; },
  };
}

// Recovery is invoked once, after the splash is visible. The caller supplies the existing checkpoint logic.
export function createFallSequence() {
  const effect = { kind: null, position: [0, 0, 0], elapsed: Infinity, pending: false };
  return {
    effect,
    start(kind, position) {
      if (effect.pending) return false;
      Object.assign(effect, { kind, position: [...position], elapsed: 0, pending: true });
      return true;
    },
    tick(dt, recover) {
      effect.elapsed += Math.max(0, dt);
      if (!effect.pending || effect.elapsed < 0.45) return false;
      effect.pending = false;
      recover();
      return true;
    },
    reset() { Object.assign(effect, { kind: null, elapsed: Infinity, pending: false }); },
  };
}
