import { closedSides, shellFloor } from './stageShell.js';
import { stageFocus } from './stagePresentation.js';
import { getBounds, isUpright } from './spatialGeometry.js';
import { ambienceDisabled } from './localRepairSwitch.js';

// 見た目の仕上げ（照明・背景）。配置は変えず、描画の側で足す。
// 屋内（壁が3辺以上を囲む平らな場面）: 入口から主役へ向かう線の上に、暖かい点光源を2〜3個（主役の真上と、その手前）。
//   窓の外・床の外側は少し暗くして、部屋が主題として浮かぶようにする。
// 屋外: 背景の下半分（地平線より下）が暗く沈みすぎないよう持ち上げる。
// 数値はAIに任せず、ここで場面の実寸（壁の高さ・主役の位置・入口の向き）から計算する。
const WARM = '#ffd7a1';

export function stageAmbience(objects, rationale = null) {
  if (ambienceDisabled() || !Array.isArray(objects) || !objects.length) return null;
  const walls = objects.filter(o => o.role === 'wall' && o.type === 'box' && isUpright(o) && Array.isArray(o.size) && o.size[1] >= 1.8 && !o.customModelUrl);
  const floor = shellFloor(objects) || objects.find(o => o.role === 'ground' && o.type === 'box');
  if (!floor || objects.some(o => o.id === '__generated_terrain')) return { kind: 'outdoor', groundTone: rationale?.generation_atmosphere ? .75 : 1, lights: [] };
  const b = getBounds(floor), span = { minX: b.minX, maxX: b.maxX, minZ: b.minZ, maxZ: b.maxZ };
  if (!walls.length || closedSides(walls, span) < 3) return { kind: 'outdoor', groundTone: rationale?.generation_atmosphere ? .75 : 1, lights: [] };
  const top = Math.min(...walls.map(w => w.pos[1] + w.size[1] / 2)), floorY = floor.pos[1] + floor.size[1] / 2;
  const lampY = Math.max(floorY + 2.2, top - .35);
  const focus = stageFocus(objects, rationale?.generation_space);
  const centre = [(span.minX + span.maxX) / 2, (span.minZ + span.maxZ) / 2];
  const subject = focus ? [focus.pos[0], focus.pos[2]] : centre;
  // 入口から主役へ: 入口側（床の中心から見て主役の反対側）の端。
  const away = [centre[0] - subject[0], centre[1] - subject[1]], len = Math.hypot(...away);
  const entrance = len > 1 ? [subject[0] + away[0] / len * Math.max(len * 2, 4), subject[1] + away[1] / len * Math.max(len * 2, 4)] : [span.minX, span.maxZ];
  const clamp = ([x, z]) => [Math.min(span.maxX - .8, Math.max(span.minX + .8, x)), Math.min(span.maxZ - .8, Math.max(span.minZ + .8, z))];
  const at = t => clamp([subject[0] + (entrance[0] - subject[0]) * t, subject[1] + (entrance[1] - subject[1]) * t]);
  const lights = [{ at: at(0), intensity: 1 }, { at: at(.45), intensity: .7 }, { at: at(.9), intensity: .5 }]
    .map(l => ({ pos: [l.at[0], lampY, l.at[1]], color: WARM, intensity: l.intensity, distance: Math.max(6, Math.min(14, Math.hypot(span.maxX - span.minX, span.maxZ - span.minZ) * .6)) }));
  return { kind: 'indoor', groundTone: .5, backdrop: .85, lights };
}

// '#rrggbb' scaled toward black (a plain hex string, so the renderer and tests need no colour library).
export function dimHex(hex, factor) {
  const m = /^#([0-9a-f]{6})$/i.exec(String(hex).trim());
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  return '#' + [n >> 16, (n >> 8) & 255, n & 255].map(v => Math.max(0, Math.min(255, Math.round(v * factor))).toString(16).padStart(2, '0')).join('');
}
