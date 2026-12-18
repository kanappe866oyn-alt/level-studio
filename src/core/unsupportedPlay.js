// Play that a request can ask for but the test play cannot do. The test play is walking only (QuickGuide, generationQuality): no jump, no
// ladder, no moving floor, and the app holds no enemy, boss, detection, timer, score or damage, and the switch / key / trap roles are
// markers that do nothing. A layout alone does not make such play valid ("届きそうで普通のジャンプでは届かない足場" is only a floor at some height),
// so the request is recorded as unmet in the user's own words instead of being laid out and described as achieved. The AI reading may
// name the same limit; then nothing is added (see `declaredAlready`). Wording that refuses the feature ("敵は出さない", "ジャンプは不要")
// is the request, not a missing capability, and is left alone.
const FEATURES = [
  { feature: 'jump', label: 'ジャンプ・二段ジャンプなどの跳躍', words: /二段ジャンプ|ダブルジャンプ|三段ジャンプ|壁ジャンプ|ジャンプ|跳び越|跳び移|飛び越|飛び移|滑空/, reason: 'テストプレイは歩行専用で、ジャンプはできません' },
  { feature: 'enemy', label: '敵・ボス・戦闘・発見の判定', words: /中ボス|ボス戦|ボス|(?<![素好])敵|エネミー|モンスター|魔物|雑魚|ザコ|戦闘|戦って|巡回|警備兵/, reason: 'このアプリには敵やボスの動き、発見される判定、戦闘の仕組みがありません' },
  { feature: 'puzzle', label: '謎解き・仕掛けの作動', words: /謎解き|謎を解|パズル|ギミック|仕掛けを(?:解|調べ|動か|作動)|スイッチを(?:押|入れ)|鍵を(?:集|探|見つけ|使)/, reason: 'スイッチ・鍵・罠の役は目印で、押す・開けるなどの動作はありません' },
  { feature: 'ladder', label: 'はしご・ロープの昇降', words: /はしご|梯子|ロープを登|クライミング|登攀/, reason: 'テストプレイは歩行専用で、はしごやロープの昇降はできません' },
  { feature: 'moving', label: '動く足場・エレベーター', words: /動く足場|動く床|エレベーター|昇降機|ゴンドラ/, reason: 'テストプレイは歩行専用で、動く足場に乗る移動はできません' },
  { feature: 'timer', label: '制限時間・得点・体力', words: /制限時間|タイムアタック|スコア|得点|ライフ制|体力ゲージ|ダメージ/, reason: 'このアプリには時間・得点・体力の仕組みがありません' },
  { feature: 'swim', label: '泳ぎ', words: /泳(?:ぐ|げ|い)/, reason: 'テストプレイは歩行専用で、泳ぐことはできません' },
];
// What follows the feature word inside its own clause and refuses it.
const REFUSED = /^[^、。！？]{0,14}?(?:不要|いらない|要らない|なし|無し|出さない|置かない|使わない|入れない|なくてい|しなくてい|いなくてい|必要ない|なしで|避け|嫌|禁止)/;
// Combat mode is an arena for opposing players: its own 敵 is the other side, not a computer enemy.
const COMBAT_OWN = /^(?:敵|戦闘|戦って)$/;

// Returns [{ feature, label, reason, words, evidence, evidences }]; evidence is the request's first sentence asking for it, evidences all of
// them, each unchanged.
export function unsupportedPlayFeatures(request, { mode = 'free' } = {}) {
  const text = typeof request === 'string' ? request : '';
  if (!text.trim()) return [];
  const found = [];
  for (const sentence of text.split(/(?<=[。！？\n])/)) {
    const quote = sentence.trim();
    if (!quote || quote.length > 300) continue;
    for (const item of FEATURES) {
      if (item.feature === 'swim' && (mode === 'free' || mode === 'athletic')) continue;
      const words = new RegExp(item.words.source, 'g');
      for (const match of quote.matchAll(words)) {
        if (mode === 'combat' && item.feature === 'enemy' && COMBAT_OWN.test(match[0])) continue;
        if (REFUSED.test(quote.slice(match.index + match[0].length))) continue;
        const known = found.find(f => f.feature === item.feature);
        if (known) known.evidences.push(quote);
        else found.push({ feature: item.feature, label: item.label, reason: item.feature === 'swim' ? 'このモードの水は落下として扱うため、泳ぐことはできません' : item.reason, words: item.words, evidence: quote, evidences: [quote] });
        break;
      }
    }
  }
  return found;
}

// True when a limit the AI already declared names the same feature, so the same limit is not stated twice.
// A design goal quoting a sentence that asks for such play and naming it (「二段ジャンプを使わせる」) cannot be met by any layout. It is recorded as
// unsupported (above) and not carried as a goal: the final review would fail it whatever is built and the user would get no stage at all.
// A goal of that sentence that does not name the play (「基地にする」) stays.
export function withoutUnachievablePlayGoals(goals, request, options = {}) {
  const features = unsupportedPlayFeatures(request, options);
  if (!features.length) return goals;
  return goals.filter(goal => goal.source !== 'request' || !features.some(f => f.evidences.some(sentence => sentence.includes(goal.evidence) || goal.evidence.includes(sentence)) && (f.words.test(goal.description) || f.words.test(goal.evidence))));
}

export const declaredAlready = (declared, feature) => declared.some(note => FEATURES.find(f => f.feature === feature)?.words.test(note));

export function unsupportedPlayNotes(request, declared = [], options = {}) {
  return unsupportedPlayFeatures(request, options)
    .filter(f => !declaredAlready(declared, f.feature))
    .map(f => `${f.label}: ${f.evidences.slice(0, 3).map(sentence => `「${sentence}」`).join('')}は再現できません（${f.reason}）。配置だけでは成立しないため、達成扱いにしません。`);
}
