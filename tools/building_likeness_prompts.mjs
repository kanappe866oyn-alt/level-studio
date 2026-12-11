// (2026-12-04, docs chapter 61 stage 0) The extra fixed requests of the likeness yardstick: the sentences of recheck 8
// (最終チェック_2026-11-23.md, with their seeds) and the 「〜の中で撃ち合う」 / inn / office ones the chapter is asked to
// check. Written before any code of the chapter changed; do not edit after this commit. The 35 requests of chapter 60
// (tools/diorama_interior_prompts.mjs) are measured too (tools/building_likeness_eval.mjs).
//   group  indoor-free / indoor-fps / grounds as in chapter 60
export const LIKENESS_PROMPTS = [
  { id: 'r-i1', group: 'indoor-free', intent: 'free', text: 'お屋敷の中を探検する', seed: 2101 },
  { id: 'r-i2', group: 'indoor-free', intent: 'free', text: '学校の中を探検する', seed: 2102 },
  { id: 'r-i3', group: 'indoor-free', intent: 'free', text: '病院の中を探検する', seed: 2103 },
  { id: 'r-i4', group: 'indoor-free', intent: 'free', text: 'お城の中を探検する', seed: 2104 },
  { id: 'r-i5', group: 'grounds', intent: 'free', text: '学校と校庭', seed: 2105 },
  { id: 'r-i6', group: 'grounds', intent: 'free', text: '丘の上のお屋敷', seed: 2106 },
  { id: 'r-i7', group: 'indoor-fps', intent: 'fps', text: '学校の中で撃ち合うチーム戦', seed: 2107 },
  { id: 'r-d1', group: 'grounds', intent: 'free', text: '丘の上の古いお屋敷', seed: 1001 },
  { id: 'r-d2', group: 'indoor-free', intent: 'free', text: '古いお屋敷の中を、部屋をめぐって探索する', seed: 1002 },
  { id: 'x-f1', group: 'indoor-fps', intent: 'fps', text: '病院の中で撃ち合うチーム戦', seed: 2111 },
  { id: 'x-f2', group: 'indoor-fps', intent: 'fps', text: 'お城の中で撃ち合う', seed: 2112 },
  { id: 'x-f3', group: 'indoor-fps', intent: 'fps', text: '駅の中で撃ち合う', seed: 2113 },
  { id: 'x-f4', group: 'indoor-fps', intent: 'fps', text: '旅館の中で撃ち合う', seed: 2114 },
  { id: 'x-i1', group: 'indoor-free', intent: 'free', text: '旅館の中を探検する', seed: 2115 },
  { id: 'x-i2', group: 'indoor-free', intent: 'free', text: 'オフィスビルの中を見て回る', seed: 2116 },
  { id: 'x-i3', group: 'indoor-free', intent: 'free', text: '3階建ての学校の中を探検する', seed: 2117 },
  { id: 'x-g1', group: 'grounds', intent: 'free', text: '3階建ての校舎と校庭', seed: 2118 },
];
