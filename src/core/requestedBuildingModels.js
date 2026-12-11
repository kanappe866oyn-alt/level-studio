// Check a literal request for shipped model types against variant numbers,
// never the free-form names the model gives its objects.
const models = [
  { variant: 4, label: '店舗付き住宅', words: '店舗付き住宅|店舗つき住宅|店舗併用住宅' },
  { variant: 5, label: '町家', words: '町家|町屋' },
  { variant: 6, label: '倉庫', words: '小さな倉庫|倉庫' },
];
export function inspectRequestedBuildingModels(objects, request) {
  const digits = { 一: '1', 二: '2', 三: '3', 四: '4', 五: '5', 六: '6', 七: '7', 八: '8', 九: '9' };
  const text = request.normalize('NFKC').replace(/[一二三四五六七八九](?=\s*(?:棟|軒))/g, n => digits[n]);
  const checks = [];
  for (const model of models) {
    const patterns = [new RegExp(`(?:${model.words})(?:を|は|が)?\\s*(\\d+)\\s*(?:棟|軒)(?!\\s*(?:以上|以下|程度|ほど|くらい|ぐらい|前後))`, 'g'),
      new RegExp(`(?<![\\d約])(?<number>\\d+)\\s*(?:棟|軒)の(?:${model.words})`, 'g')];
    const values = [...new Set(patterns.flatMap(pattern => [...text.matchAll(pattern)].filter(m => {
      const before = text.slice(Math.max(0, m.index - 12), m.index);
      const after = text.slice(m.index + m[0].length);
      return !/(?:約|最低|少なくとも|最大|およそ|だいたい)\s*$/.test(before)
        && !/^\s*(?:(?:は|が|を)?(?:不要|なし|無し|置かない|使わない)|ではなく)/.test(after);
    }).map(m => Number(m[1]))))];
    if (values.length !== 1) continue; // Conflicting or qualified counts need semantic review.
    const actual = objects.filter(o => o.role === 'building' && !o.customModelUrl && (o.variant || 1) === model.variant).length;
    checks.push({ label: model.label, variant: model.variant, expected: values[0], actual, passed: actual === values[0] });
  }
  return { checked: checks.length, checks, issues: checks.filter(c => !c.passed).map(c =>
    `要求不一致: ${c.label}を${c.expected}棟指定しましたが、実際のbuilding variant=${c.variant}は${c.actual}棟です。nameを書き換えるだけではモデルは変わりません。対応するvariantと実寸を指定し、敷地・位置・向きを整えてください。`) };
}
