import { closedSides, shellFloor } from './stageShell.js';
import { inspectFeatureAccess, inspectCarryClearance } from './featureAccess.js';

// 完了時の確認: 依頼が求める壁・入口・歩行接続が、最終の配置に実際にあるか。欠けていれば「要再生成」と数えて画面に出す。
// 場所の種類（屋内/屋外）は依頼文の語から読む。起伏・画像・座標固定は対象外。見た目の良し悪しは判定しない。
const ENCLOSED = /店内|屋内|室内|部屋|工房|入口を入|入口から入|扉|ドア|ホール|ロビー|カフェ|教室|研究所/;
const NO_WALLS = /(?:壁|塀|柵|囲い|囲み|フェンス|生垣)(?:は|を|も)?(?:なし|不要|置かない|作らない|のない|がない|無し)|吹き抜け|開け(?:た|っ放し|放し)/;

export function inspectGenerationCompleteness(objects, request = '', { mode = 'free', hasImage = false, terrain = false } = {}) {
  const missing = [];
  if (mode !== 'free' || hasImage) return { checked: false, missing };
  const text = String(request).normalize('NFKC');
  const floor = shellFloor(objects);
  if (!terrain && floor && ENCLOSED.test(text) && !NO_WALLS.test(text)) {
    const walls = objects.filter(o => o.role === 'wall');
    const span = { minX: floor.pos[0] - floor.size[0] / 2, maxX: floor.pos[0] + floor.size[0] / 2, minZ: floor.pos[2] - floor.size[2] / 2, maxZ: floor.pos[2] + floor.size[2] / 2, top: floor.pos[1] + floor.size[1] / 2 };
    const sides = walls.length ? closedSides(walls, span) : 0;
    if (!walls.length || sides < 2) missing.push('壁');
    const entrance = objects.some(o => o.role === 'door') || walls.some(w => /入口/.test(w.name || '')) || (walls.length > 0 && sides < 4);
    if (walls.length && !entrance) missing.push('入口');
  }
  const access = inspectFeatureAccess(objects, { buildings: true });
  if (access.unreachable?.length) missing.push('設備へ歩ける経路');
  // A long thing (a bicycle) pushed from the entrance to the workbench needs about 1 m: said apart from the walking check.
  const carry = !terrain && !access.unreachable?.length && /運|自転車|台車|カート|搬入|搬出|荷物/.test(text) ? inspectCarryClearance(objects) : { narrow: [] };
  return { checked: true, missing, unreachable: access.unreachable || [], carryNarrow: carry.narrow || [] };
}
