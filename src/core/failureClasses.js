// Where a generation stopped, told from the error it ended with. Pure text rules, no request and no stage change.
// The five classes are the ones the finishing checklist separates: reading the request, choosing models,
// placing, the walking check, and the provider. Each line of a message is sorted on its own; the first
// line that says something specific names the class, the rest are kept as `also`.
export const FAILURE_CLASSES = {
  reading: '読み取り（要求の整理・設計目標の照合）',
  model: 'モデル選択（名前と実物の取り違え・役の誤用）',
  placement: '配置（交差・支持・領域・間隔）',
  walking: '歩行検査（通行の閉塞・届かない床）',
  provider: '提供元エラー（上限・過負荷・接続）',
  other: 'その他（どの段階か文面から決められない）',
};

const HEADER = /^(?:同じ種類の問題が修正されなかったため[^。]*。|指定条件・配置の検証を通過できませんでした。|場所ごとの構成を展開できませんでした。|用途ごとの使用領域を設計できませんでした。)/;

// [class, kind, pattern]. Earlier rows win for one line; walking and model rows come before the broad placement words.
const RULES = [
  ['walking', 'スタートに立てる床が無い', /スタートに立てる床/],
  ['walking', '地形に埋まったスタート・ゴール', /地形・床の中に埋まって/],
  ['walking', '道・通路の閉塞', /指定幅の閉塞|往復歩行できない|道を.*塞|塞がれ/],
  ['walking', '道・通路を植栽・物が塞ぐ', /植物の根元が.*(?:散策路|道).*(?:形状上|曲線上)|歩く帯を空ける/],
  ['walking', '歩いて届かない床', /歩行経路を確認できません|往復歩行を検証できません|歩いて届く/],
  ['model', '名前と実物の取り違え', /名前は.*(?:実際のモデル|ですが)|名前だけで代用/],
  ['model', '役の誤用（歩行床を柱・梁に使う等）', /corridorは薄い歩行床|高い柱・梁には使えません|roleの誤り|role=lightは/],
  ['model', '天板の無いモデルへ載せる', /天板が登録されていない|support_memberには|実際の支持面を持つ/],
  ['model', 'surfaceYの誤用', /surfaceYは/],
  ['model', 'surface・profileの付け方の誤り', /surfaceは|profileにoutline|地形設定はlandform専用/],
  ['model', '支持先の指定の誤り', /support_member|supportIdが存在しない/],
  ['reading', '寸法の矛盾（指示どうし）', /指示の寸法が両立しません/],
  ['reading', '個数・数値の読み違い', /要求不一致|要求整理の不一致|条件の数値が引用と一致/],
  ['reading', '根拠の引用が原文にない', /根拠が参照元にありません|根拠が不正|evidence|引用/],
  ['reading', '設計目標の未達・確認失敗', /設計目標未達|設計目標の確認|要求の取りこぼし|配置のまとまり未達/],
  ['placement', '実モデルの交差', /交差/],
  ['placement', '支持面が無い・浮き', /支持|底面全体|浮/],
  ['placement', '領域・組の容量不足', /収まりません|min_assemblies|使用領域|placement_region|units\.id|保持する床/],
  ['placement', '地面からのはみ出し', /はみ出|地面の内側|床の内側/],
  ['placement', '間隔の計画の未達', /間隔/],
  ['placement', '用途のまとまりの物体IDが最終配置に無い', /composition_groups|元の実物IDが欠落|最終配置にありません/],
  ['placement', '配置の形式が不正・規模の上限', /placement_grid|placements|rows\/columns|objectsの配列|形式が不正|実物の総数が|株数が|道や壁の更新には|noneの間隔/],
];

export function classifyLine(line) {
  for (const [klass, kind, pattern] of RULES) if (pattern.test(line)) return { klass, kind };
  return null;
}

export function classifyFailure({ code, error } = {}) {
  const text = String(error || '');
  const status = Number(code);
  if (status === 429) return { primary: 'provider', kind: '上限（429）', also: [], sample: text.slice(0, 80) };
  if (status === 503 || status === 504 || status === 500) return { primary: 'provider', kind: `過負荷（${status}）`, also: [], sample: text.slice(0, 80) };
  if (status === 400) return { primary: 'provider', kind: '要求の拒否（400）', also: [], sample: text.slice(0, 80) };
  if (code && code !== 'GENERATION_VALIDATION' && /^Generation stopped/.test(text)) return { primary: 'provider', kind: `接続・その他（${code}）`, also: [], sample: text.slice(0, 80) };
  const lines = text.split('\n').map(s => s.trim().replace(HEADER, '').replace(/^[。\s]+/, '')).filter(Boolean);
  const found = [];
  for (const line of lines) {
    // A single line can hold several sentences; each sentence is sorted on its own.
    for (const part of line.split('。')) {
      const hit = part.trim() ? classifyLine(part) : null;
      if (hit) found.push({ ...hit, part: part.trim() });
    }
  }
  if (!found.length) return { primary: 'other', kind: '分類できない検証失敗', also: [], sample: lines[0]?.slice(0, 120) || text.slice(0, 120) };
  const first = found[0];
  return { primary: first.klass, kind: first.kind, also: [...new Set(found.slice(1).map(f => f.klass).filter(k => k !== first.klass))], sample: first.part.slice(0, 120) };
}
