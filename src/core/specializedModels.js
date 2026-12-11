import REGISTERED_LIBRARY from '../data/model_library.json' with { type: 'json' };
import { localRepairDisabled } from './localRepairSwitch.js';

// 専用モデルの優先: 依頼が「陶芸」と言うのに、同じ種類（窯・棚・台など、名前の末尾が同じ）の汎用モデル（石窯）が選ばれたとき、
// 依頼の語がタグに入っている専用モデル（陶芸窯）があれば入れ替える。同じ役・同じ位置・向きのまま、モデル番号だけを変える。
// 依頼の語がどちらのタグにも無いとき、両方にあるときは何もしない。AIが自作した物（surface・自作形状）・指定した物は触らない。
const normalize = s => String(s || '').normalize('NFKC').toLowerCase();
// The kind of thing a label ends in: a shared two-character ending (陳列棚, 作業台は別), or one of the few single characters that name a specific kind of equipment.
const SPECIFIC_ONE = new Set(['窯', '炉', '釜']);
const endings = label => { const s = normalize(label).replace(/[^\p{Script=Han}\p{Script=Katakana}ー]+$/u, ''); return [s.slice(-3), s.slice(-2), SPECIFIC_ONE.has(s.slice(-1)) ? s.slice(-1) : ''].filter(e => e && e.length >= 1); };
const sameKind = (a, b) => { const x = endings(a), y = endings(b); return x.some(e => y.includes(e) && (e.length >= 2 || SPECIFIC_ONE.has(e))); };
const tagsOf = info => (Array.isArray(info?.tags) ? info.tags : []).map(normalize).filter(tag => tag.length >= 2);

export function preferSpecializedModels(draft, request = '') {
  const unchanged = { draft, changes: [] };
  if (localRepairDisabled() || !Array.isArray(draft?.objects)) return unchanged;
  const text = normalize(request);
  const entries = Object.entries(REGISTERED_LIBRARY).filter(([key]) => key.startsWith('prop/'));
  const changes = [];
  const objects = draft.objects.map(o => {
    if (!o || o.role !== 'prop' || o.type !== 'box' || o.customModelUrl || o.surface || o.attachment || !Number.isInteger(o.variant)) return o;
    const current = REGISTERED_LIBRARY[`prop/${o.variant}`];
    if (!current) return o;
    const wanted = tag => text.includes(tag);
    if (tagsOf(current).some(wanted)) return o;
    const better = entries.filter(([key, info]) => key !== `prop/${o.variant}` && sameKind(info.label, current.label) && info.category === current.category && tagsOf(info).some(wanted));
    if (better.length !== 1) return o;
    const [key, info] = better[0], variant = Number(key.split('/')[1]);
    changes.push({ id: o.id, kind: 'specializedModelPreferred', reason: `依頼の語（${tagsOf(info).filter(wanted).join('・')}）に合う専用の${info.label}があるため、汎用の${current.label}から入れ替えた（位置・向きは変更なし）`, before: { key: `prop/${o.variant}` }, after: { key } });
    return { ...o, variant, material: 0 };
  });
  return changes.length ? { draft: { ...draft, objects }, changes } : unchanged;
}
