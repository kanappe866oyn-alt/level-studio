// (2026-11-30, docs chapter 57) the light textured MegaKit models (public/vegetation-lite, CC0) drawn for the trees and the
// ground cover (render/vegetation.js, render/groundCover.js). Kept free of three.js so kit.js MODEL_PATHS (what the
// desktop exe ships) can list them.
export const LITE_TREES = ['vegetation-lite/tree16', 'vegetation-lite/tree17', 'vegetation-lite/tree18', 'vegetation-lite/tree19',
  // (2026-12-01, docs chapter 58) MegaKit DeadTree_1 for the dead trees
  'vegetation-lite/deadtree1'];
export const LITE_COVER = ['vegetation-lite/plant21', 'vegetation-lite/plant22', 'vegetation-lite/plant23', 'vegetation-lite/plant24',
  'vegetation-lite/plant12', 'vegetation-lite/plant14', 'vegetation-lite/plant18', 'vegetation-lite/plant20', 'vegetation-lite/plant29'];
// (2026-12-01, docs chapter 59) MegaKit Bush_Common (its leaves turned green, tools/recolor_glb_leaves.py) for the round
// bushes, and TwistedTree_1 (leaves turned green too) for the giant tree (render/foliage.js)
export const BUSH_PATHS = ['vegetation-lite/bush16', 'vegetation-lite/twisted1'];
export const VEGETATION_PATHS = [...LITE_TREES, ...LITE_COVER, ...BUSH_PATHS];
