// (2026-12-14, ch.79) The scoring prompt and its answer shape, moved out of App.jsx (handleAIEvaluation) unchanged so
// the server's prompt pack (tools/build_ai_prompt_pack.mjs) gives the same text. The blank lines are the ones the
// old template literal had. The schema is the SDK's SchemaType values written as plain strings (the same object).
export const REVIEW_SCHEMA = {
  type: 'object',
  properties: {
    score: { type: 'integer', description: '100点満点での総合スコア' },
    comment: { type: 'string', description: 'プロのレベルデザイナーとしての総合的な講評' },
    strengths: { type: 'array', items: { type: 'string' } },
    improvements: { type: 'array', items: { type: 'string' } },
  },
  required: ['score', 'comment', 'strengths', 'improvements'],
};

// mode: the game mode; rationaleJson: JSON.stringify(designRationale); sceneJson: serializeSceneForAI(objects)
export function reviewPrompt({ mode, rationaleJson, sceneJson }) {
  return 'あなたはプロのゲームレベルデザイナーおよびQAテスターです。\n\n'
    + `現在のゲームモード: 【${mode}】\n\n\n\n`
    + '【設計者の意図】\n\n'
    + `${rationaleJson}\n\n\n\n`
    + '【オブジェクト配置】\n\n'
    + `${sceneJson}\n\n\n\n`
    + 'このデータを解析し、現在のゲームモードの観点から、「設計者の意図がどれくらい実現されているか」と「プレイ可能性（Playability）」を厳しく評価してください。\n\n'
    + '指定されたJSONスキーマに従って、100点満点のスコア、全体講評、良い点、改善点を出力してください。';
}
