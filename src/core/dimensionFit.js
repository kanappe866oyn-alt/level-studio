// Sizes a request states can contradict each other: 「床は8m四方」「幅6mの建物を2棟、横に並べて」「間には幅2mの道」 needs 6+2+6 = 14 m of
// floor, not 8. Generating anyway would shrink the buildings, widen the floor or drop one, each of which the request forbids or never
// asked for ("建物は縮めないで"), and the stage would be reported as fitting. So the contradiction is found from the request's own numbers
// before anything is generated and is told to the user, who decides which size to change. Only what the numbers prove is reported:
// items in a row (横/縦に並べる) with stated widths and an optional stated gap, against the stated floor side.
const NUMBER = String.raw`(\d+(?:\.\d+)?)`;
const METRES = String.raw`\s*(?:m|メートル)`;
const itemPattern = () => new RegExp(String.raw`幅\s*${NUMBER}${METRES}\s*の\s*([^\d、。！？\s]{1,12}?)\s*を?\s*${NUMBER}\s*(?:棟|個|つ|基|軒|台|枚|本|区画)`, 'g');
const GAP = new RegExp(String.raw`(?:間|あいだ)に?は?[^。！？]{0,12}?(?:幅|間隔|すき間|隙間)\s*${NUMBER}${METRES}`);
const ARRANGED = /並べ|並び|一列/;
const AGAINST_DEPTH = /縦に|縦一列|縦並び|奥に|奥行方向/;
const AGAINST_WIDTH = /横に|横一列|横並び/;
const SQUARE = new RegExp(String.raw`${NUMBER}${METRES}\s*四方`);

const fullwidth = text => text.replace(/[０-９．]/g, c => c === '．' ? '.' : String.fromCharCode(c.charCodeAt(0) - 0xfee0));

// floor: { width, depth } in metres as the request states them (either may be missing). Returns the contradictions as sentences.
export function inspectRequestedDimensionFit(request, floor = {}) {
  const text = typeof request === 'string' ? fullwidth(request) : '';
  if (!text) return [];
  const sentences = text.split(/(?<=[。！？\n])/).map(sentence => sentence.trim()).filter(Boolean);
  let { width: floorWidth, depth: floorDepth } = floor;
  for (const sentence of sentences) {
    const side = sentence.match(SQUARE);
    if (side) { floorWidth ??= Number(side[1]); floorDepth ??= Number(side[1]); }
  }
  if (!Number.isFinite(floorWidth) && !Number.isFinite(floorDepth)) return [];
  const issues = [];
  sentences.forEach((sentence, index) => {
    const neighbours = [sentence, sentences[index + 1] || '', sentences[index - 1] || ''];
    for (const item of sentence.matchAll(itemPattern())) {
      const width = Number(item[1]), noun = item[2], count = Number(item[3]);
      if (!(width > 0) || !Number.isInteger(count) || count < 2) continue;
      // the items must be said to stand in a row, in this sentence or the next; otherwise the numbers prove nothing about one floor side
      if (!ARRANGED.test(sentence) && !ARRANGED.test(sentences[index + 1] || '')) continue;
      const arrangement = [sentence, sentences[index + 1] || ''].join(' ');
      const axis = AGAINST_DEPTH.test(arrangement) ? 'depth' : AGAINST_WIDTH.test(arrangement) ? 'width' : 'either';
      const available = axis === 'depth' ? floorDepth : axis === 'width' ? floorWidth : Number.isFinite(floorWidth) && Number.isFinite(floorDepth) ? Math.max(floorWidth, floorDepth) : NaN;
      const gapMatch = neighbours.map(part => part.match(GAP)).find(Boolean);
      const gap = gapMatch ? Number(gapMatch[1]) : 0;
      const needed = width * count + gap * (count - 1);
      if (!Number.isFinite(available) || needed <= available + 0.01) continue;
      const sum = `${width}m×${count}${gap ? ` + 間${gap}m×${count - 1}` : ''} = ${+needed.toFixed(2)}m`;
      const side = axis === 'depth' ? '奥行' : axis === 'width' ? '幅' : '長い方の辺';
      issues.push(`「${sentence}」: 幅${width}mの${noun}を${count}つ並べるには${sum}が必要ですが、床の${side}は${available}mです。指定された寸法を変えて生成する（縮める・減らす・床を広げる）ことはしません。床の広さ・幅・数・間隔のどれかを変えてください。`);
    }
  });
  return [...new Set(issues)];
}
