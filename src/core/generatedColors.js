import { isGeneratedPrimitive } from './generatedSurface.js';

// Check only explicit colours that the AI itself assigns to a named part from
// the request. Do not recolour a whole scene or infer a theme-wide palette.
export function inspectGeneratedNamedColors(objects, request) {
  const colors = ['濃紺', '青緑', '赤', '青', '緑', '黄', '紫', '白', '黒'];
  return objects.filter(isGeneratedPrimitive).flatMap(o => {
    const desired = colors.find(name => new RegExp(`${name}(?:い|色|の)`).test(o.name || '') && new RegExp(`${name}(?:い|色|の)`).test(request));
    if (!desired) return [];
    const rgb = /^#[a-f0-9]{6}$/i.test(o.color || '') ? [1, 3, 5].map(i => parseInt(o.color.slice(i, i + 2), 16) / 255) : null;
    let matches = false;
    if (rgb) {
      const max = Math.max(...rgb), min = Math.min(...rgb), d = max - min;
      let hue = d === 0 ? 0 : (max === rgb[0] ? (rgb[1] - rgb[2]) / d : max === rgb[1] ? 2 + (rgb[2] - rgb[0]) / d : 4 + (rgb[0] - rgb[1]) / d) * 60;
      if (hue < 0) hue += 360;
      const ranges = { 濃紺: [195, 265], 青緑: [155, 200], 赤: [-25, 25], 青: [195, 265], 緑: [75, 155], 黄: [35, 75], 紫: [265, 330] };
      if (desired === '赤' && hue > 335) hue -= 360;
      matches = desired === '白' ? min > .72 && d < .25 : desired === '黒' ? max < .28 : d / Math.max(max, .001) > .22 && hue >= ranges[desired][0] && hue <= ranges[desired][1] && (desired !== '濃紺' || max < .5);
    }
    return matches ? [] : [`${o.id}: 指示と部材名の「${desired}」に実際のcolor=${o.color || '未指定'}が一致しません。名前だけで色を達成したとせず、指定された部材のcolorを保持・修正してください。`];
  });
}
