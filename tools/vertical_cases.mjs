// (2026-12-09, docs chapter 69) The representative sentences of tools/vertical_capture.mjs and tools/vertical_compare_page.mjs.
export const VERTICAL_SHOW_CASES = [
  // [sentence, mode, seed, name, floor view for the 2nd picture (null: none), place to look at (district name),
  //  camera for the 2nd picture [eye, target] (a cave's passages are deep and narrow: seen from high above)]
  ['塔の中を上って屋上へ', 'free', 1, 'tower', 1, null],
  ['地下室のあるお屋敷の中を探検する', 'free', 3, 'basement', -1, null],
  ['洞窟を探検する', 'free', 5, 'cave', 1, null, [[0, 62, 22], [0, -4, -9]]],
  ['崖の上の道を歩く', 'free', 16, 'cliff', null, '崖の上の道（西）'],
];
