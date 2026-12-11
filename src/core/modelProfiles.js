// Models offered in AI settings, with what has actually been measured in this app's generation
// (eval/ and the 2026-10-27 public-build checks). A note says what was seen, not what is expected.
export const DEFAULT_CLOUD_MODEL = 'gemini-3.5-flash-lite';

export const MODEL_PROFILES = [
  { key: 'lite', id: 'gemini-3.5-flash-lite', label: 'Flash-Lite 3.5（軽量・動作確認済み）',
    note: '軽量モデル。文章のみの生成は公開版で、画像つきの生成は評価ツールで、成功を確認済みです。画面からの画像つき生成は未確認です。配置のまとまりを過大評価する例があり、実寸の間隔検査で停止することもあります。全体の品質比較は未測定です。' },
  {key:'flash25',id:'gemini-2.5-flash',label:'Flash 2.5（室内構成の比較済み）',
    note:'同じ共同制作室で、中央の対面席・壁際の席・収納・休憩場所を含む生成と、宇宙基地の生成を確認しました。Liteより通信時間が長い例があり、庭園では植栽位置の修正失敗も記録しています。全テーマの品質保証ではありません。'},
  { key: 'flash', id: 'gemini-flash-latest', label: 'Flash（自動更新）',
    note: '最新のFlash。このアプリの生成では、時間切れ・503エラーの記録があり、原因は調査中です。失敗したときは軽量モデルを選んでください。品質の比較は未測定です。' },
  { key:'flash35',id:'gemini-3.5-flash',label:'Flash 3.5（固定名・試験中）',
    note:'固定名のFlash。植栽の配置修正と照合は成功しました。新規生成では間隔条件の未達や、一時的な503も記録しており、安定性・全体の品質は確認中です。選択したモデルの利用枠・料金が適用されます。' },
  { key: 'pro', id: 'gemini-pro-latest', label: 'Pro（自動更新）',
    note: '最新のPro。このアプリの生成では未測定です。無料枠の対象外になることがあります。' },
];

export const modelProfileKey = model => MODEL_PROFILES.find(profile => profile.id === model)?.key ?? 'custom';
export const modelProfile = model => MODEL_PROFILES.find(profile => profile.id === model) ?? null;

export function generationModelChoices(models = [], current = '') {
  const candidates = models.length ? models : [...MODEL_PROFILES, { id: 'gemini-2.5-pro', label: 'gemini-2.5-pro' }];
  const choices = [...new Map(candidates.map(({ id, label }) => [id, { id, label: label || id }])).values()];
  if (current && !choices.some(option => option.id === current)) choices.unshift({ id: current, label: `${current}（現在の選択）` });
  return choices;
}
