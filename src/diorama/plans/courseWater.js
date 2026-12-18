// A self-contained tank above the existing fall-water. Its bottom cannot
// intersect that hazard, even when the course runs at ground level.
import { ring } from '../kit.js';

export const DIVE_WORDS = ['途中で潜る', '途中で泳ぐ', '水路をくぐる', '水中トンネル', '水中区間', '水中の区間', '潜水区間', '潜る水', '水中を進', '水中を泳', '水中で泳', '潜って進', '潜って抜け', '泳いで抜け', '泳いで進', '泳ぐ', '泳げる', '沈んだ遺跡', '沈んだ洞窟', '沈んだ通路', '沈んだ船', '沈んだ神殿', '水没した', 'underwater tunnel', 'dive section', 'submerged passage'];
export function wantsDive(text = '') {
  // Negation belongs to its clause: a neighbouring land obstacle is not removed.
  return String(text).split(/[、。！？\n]/).some(s => (DIVE_WORDS.some(w => s.toLowerCase().includes(w)) || /沈んだ.{1,12}(?:を抜け|をくぐ|を通)/.test(s)) && !/潜らない|潜水なし|水中なし|水中区間なし|水中.*(?:不要|いらない|なし)|泳がない|泳ぎ.*(?:不要|なし)/.test(s));
}
export const DIVE_MODULE = {
  name: '潜って抜ける水中区間', words: DIVE_WORDS, askOnly: true, explicitOnly: true,
  len: 25, rise: 0, level: 2,
  build(k, ctx) {
    const tier = ctx.difficulty === 'easy' ? 0 : ctx.difficulty === 'hard' ? 2 : 1;
    const current = [.3, .55, .8][tier], tunnel = [3, 4, 5][tier], gap = [4.4, 3.8, 3.2][tier];
    const color = ctx.theme.path, rim = ctx.theme.trim;
    k.tags.add('dive');
    for (const x of [1.25, 23.75]) k.floor([x, -.25, 0], [2.5, .5, 7.8], color);
    k.at(2.5, 0, 0, 0, k => {
    // Broad stair landings at both ends. The side path stays dry, so swimming
    // adds a route without substituting for existing land-route checks.
    for (let i = 0; i < 11; i++) {
      const h = (i + 1) * 3.2 / 11, x = (i + .5) * 3 / 11;
      for (const xx of [x, 20 - x]) k.floor([xx, h / 2, 0], [3 / 11 + .02, h, 7.8], color);
    }
    for (const x of [3.9, 16.1]) k.floor([x, 1.6, 0], [1.8, 3.2, 7.8], color);
    k.floor([10, -.15, 0], [10.4, .5, 4.8], '#397484'); // bed top .1
    for (const z of [-2.55, 2.55]) k.solid([10, 1.7, z], [10.4, 3.6, .3], '#456875');
    for (const z of [-3.25, 3.25]) k.floor([10, 2.95, z], [10.4, .5, 1.1], color);
    // Both rims have a visible guard on the outside.
    for (const z of [-3.95, 3.95]) k.solid([10, 3.65, z], [14, .9, .18], rim);
    // A toy world's inherited texture identifies its old factory liquid.
    // This tank is explicitly water in every world, including that world.
    k.box([10, 3.08, 0], [10.4, .04, 4.8], '#3994c6', { m: 'water', waterKind: 'dive' }).liquidType = 'water';
    k.hazard([10, 1.6, 0], [10.4, 3, 4.8], { liquidType: 'water', waterKind: 'dive', surfaceOffset: 1.5, bottomY: .1 });
    // The low roof makes descending necessary on the underwater route.
    k.floor([10, 2.85, 0], [tunnel, .7, 4.8], '#50717d'); // underside 2.5
    if (gap < 4.4) for (const sign of [-1, 1]) {
      const w = (4.8 - gap) / 2;
      k.solid([10, 1.3, sign * (gap / 2 + w / 2)], [tunnel, 2.4, w], '#50717d');
    }
    k.collider([10, 1.3, 0], [tunnel + .8, 2.4, gap], false, { swimPush: [-current, 0, 0], tag: 'water_current' });
    // A bubble column really lifts the swimmer. Its small repeated spheres
    // reuse the existing animation renderer and do not cast shadows.
    k.collider([14, 1.6, 0], [1.7, 3, 3.8], false, { swimPush: [0, 1.5 + tier * .15, 0], tag: 'water_bubbles' });
    for (let i = 0; i < 9; i++) {
      const x = 13.5 + (i % 3) * .45, z = (i % 2 ? .55 : -.55);
      const a = k.anim({ type: 'slide', dir: [0, 1, 0], amp: 2.7, period: 2.5, phase: i / 9, loop: true, center: [x, .25, z] });
      k.part('sphere', [x, .25, z], [.12, .12, .12], '#bdebf7', { a, m: 'glow', shadow: false });
    }
    for (const x of [6.2, 10, 13.7]) {
      k.at(x, 1.25, 0, Math.PI / 2, kk => ring(kk, '#87e3f1', 1.8));
      k.collider([x, .4, 0], [.7, .6, 1.25], false, { swimRing: true });
      // Bright floor arrows and bands of light also remain visible at night.
      k.box([x, .12, 0], [.8, .025, .12], '#9ae7ed', { m: 'glow' });
      k.box([x + .3, .12, .2], [.45, .025, .1], '#9ae7ed', { m: 'glow', ry: Math.PI / 4 });
      k.box([x + .3, .12, -.2], [.45, .025, .1], '#9ae7ed', { m: 'glow', ry: -Math.PI / 4 });
    }
    // Cyan entrance; gold exit and ascending bubbles give a visible way out.
    for (const [x, c] of [[4.6, '#55deed'], [15.4, '#ffd782']]) {
      for (const z of [-1.8, 1.8]) k.cyl([x, 3.7, z], [.15, 1, .15], c, { m: 'glow' });
      k.box([x, 4.2, 0], [.15, .12, 3.75], c, { m: 'glow' });
    }
    });
  },
};
