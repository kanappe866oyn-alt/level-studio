// Things seen beyond the island (round 1 of widening, 2026-11-17, docs chapter 42): the Earth outside a space station's
// windows (「窓から地球が見える」「地球を眺める」) and a range of snowy mountains behind a snow world (「雪山」「山のふもと」).
// Asked only (the words, or the AI's requirements), never by the random choice, so stages that do not ask are unchanged.
// They are scenery pieces outside the island with no colliders: the walk checks and the overview's framing (fitted to
// the terrain) do not change; they show above the far side of the stage.
import { createRng, hashString } from './rng.js';
import { createStage, stageToObjects } from './stage.js';
import { earthBackdrop, snowMountains, moonBackdrop, fireworksBackdrop, rainbowBackdrop, balloonsBackdrop } from './kitExpand.js';

export const BACKDROPS = {
  earth_view: {
    name: '窓の外の地球', words: /地球|青い星|宇宙から見た/, fits: theme => theme.id === 'scifi_station' || theme.base === 'space',
    build: (k, b) => earthBackdrop(k, b),
  },
  snow_mountain: {
    name: '雪山の山並み', words: /雪山|雪の(?:積もった|つもった|かぶった)?山|山のふもと|山並み|雪をかぶった|雪嶺|銀嶺|冬山/, fits: theme => theme.base === 'snow',
    build: (k, b, rng) => snowMountains(k, b, rng),
  },
  // round 2 (2026-11-17): the sky's own things, for any world
  moon: { name: '夜空の月', words: /満月|月夜|月明かり|月が(?:出|昇|浮)|お月見|三日月|full moon|moonlit/, fits: () => true, build: (k, b) => moonBackdrop(k, b) },
  fireworks: { name: '夜空の花火', words: /花火|fireworks/, fits: () => true, build: (k, b, rng) => fireworksBackdrop(k, b, rng) },
  // round 3: hot-air balloons (on the sky course the islands carry them instead: plans/athleticMore.js)
  hot_air_balloon: { name: '空の気球', words: /気球|熱気球/, fits: () => true, build: (k, b) => balloonsBackdrop(k, b) },
  rainbow: { name: '空の虹', words: /虹|rainbow/, fits: () => true, build: (k, b) => rainbowBackdrop(k, b) },
};

// which backdrops the request asks for: the words in the text or in an AI requirement's quote, or the tag itself
export function backdropsAsked(request = {}, theme) {
  const quotes = (request.blueprint?.requirements || []).map(r => `${r.quote || ''}`);
  const values = new Set((request.blueprint?.requirements || []).map(r => r.value));
  return Object.entries(BACKDROPS).filter(([id, b]) => b.fits(theme) && (values.has(id) || b.words.test(request.text || '') || quotes.some(q => b.words.test(q)))).map(([id]) => id);
}

function islandBox(objects) {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const o of objects) {
    if (o.role !== 'diorama' || o.diorama?.kind !== 'terrain') continue;
    x0 = Math.min(x0, o.pos[0] - o.size[0] / 2); x1 = Math.max(x1, o.pos[0] + o.size[0] / 2);
    z0 = Math.min(z0, o.pos[2] - o.size[2] / 2); z1 = Math.max(z1, o.pos[2] + o.size[2] / 2);
  }
  return Number.isFinite(x0) ? { x0, x1, z0, z1 } : { x0: -40, x1: 40, z0: -40, z1: 40 };
}

export function buildBackdrops(ids, objects, theme, stageId) {
  const b = islandBox(objects);
  return ids.flatMap((id, i) => {
    const def = BACKDROPS[id];
    const seed = hashString(`${stageId}|backdrop|${id}`);
    const stage = createStage(theme, createRng(seed), { seed });
    stage.piece(def.name, 'scenery', k => def.build(k, b, stage.rng), { label: def.name });
    return stageToObjects(stage, { stageId: `${stageId}_b${i}` }).filter(o => o.role === 'diorama').map(o => ({ ...o, id: `dio_${stageId}_backdrop${i}`, name: def.name, diorama: { ...o.diorama, backdrop: id } }));
  });
}
