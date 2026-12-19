// Surface crossings are independent of the course outline and its world.
// Keep this local vocabulary out of the AI response schema.
import { wantsUnderwater } from './underwaterCatalog.js';
const WATER_PLACE = /水(?!中|族|晶|車|道|槽|没|底)|川|河口|池|湖|沼|海|滝つぼ|滝壺|滝|運河|港|蓮|湾|湿地|入り江|潮|堤防|飛び石|飛石|浮島|浮き島|いかだ|筏|water|river|pond|lake|ocean|sea\b|raft|stepping stones/i;
const DRY = /(?:水|川|池|湖|沼|海|液体)(?:は|が|を|の)?(?:なし|無し|ない|無い|不要|いらない|使わない|使わず|置かない)|(?:no|without)\s+water/i;
const NON_WATER = /宇宙港|飛行船の発着場|枯れ川/;

export function surfaceWaterText(text = '') {
  return String(text).split(/[、。！？\n,.;]/).filter(s => !DRY.test(s)).join('、')
    // words that hold a water letter but are not water: 海賊（pirates）, 空港（airport）, 電池（battery）, 海老, 海苔
    .replace(/宇宙港|飛行船の発着場|枯れ川|水中[^、]*|水族館|水晶|海底[^、]*|湖底[^、]*|海賊|空港|電池|海老|海苔/g, '');
}

export function wantsCourseWater(text = '') {
  return !wantsUnderwater(text) && WATER_PLACE.test(surfaceWaterText(text));
}

export function waterNamedCourse(def) {
  const text = [def?.name, ...(def?.words || [])].join(' ');
  return !NON_WATER.test(text) && /水|川|池|湖|沼|海|滝|河口|運河|港|蓮|湾|湿地|入り江|潮|堤防/.test(text);
}

export function courseWaterAllowed(text = '') {
  return !DRY.test(String(text)) || wantsCourseWater(text);
}

// Explicit world words win over generic water nouns, even if an AI selected
// the old default factory. Otherwise choose a shore suited to the water.
export function courseWaterTheme(text, themes, fallback) {
  const t = surfaceWaterText(text);
  const worldText = t.replace(/水の上|水面|水辺|水上|川|河口|池|湖|沼|海|滝つぼ|滝壺|滝|運河|港|蓮の葉|蓮|湾|湿地|入り江|潮|飛び石|飛石|浮き?島|いかだ|筏|water|river|pond|lake|ocean|sea\b|raft|stepping stones/gi, '');
  const explicit = Object.entries(themes).map(([id, th]) => {
    const full = [th.name, ...(th.names || [])].some(w => w && t.includes(w));
    const hits = (th.keywords || []).filter(w => w && worldText.toLowerCase().includes(w.toLowerCase()));
    return [id, (full ? 100 : 0) + hits.reduce((n, w) => n + 2 + w.length, 0) + (hits.length && th.outdoor ? 10 : 0)];
  }).sort((a,b) => b[1]-a[1]);
  if (explicit[0]?.[1]) return explicit[0][0];
  if (/海|港|湾|入り江|潮|ocean|sea\b/i.test(t)) return 'coastal_cliffs';
  if (/川|河口|滝|river/i.test(t)) return 'forest_village';
  return fallback && fallback !== 'toy_factory' ? fallback : 'forest_village';
}
