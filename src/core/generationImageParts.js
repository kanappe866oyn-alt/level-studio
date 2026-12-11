// Keep generated geometry evidence distinct from the user's reference image.
// The layout is a schematic, never a screenshot of the resulting materials.
export function generationImageParts(prompt, { layoutImagePart, referenceImagePart } = {}) {
  return [prompt,
    ...(layoutImagePart ? ['【生成した最終配置の概略図】真上からの外接矩形。配色はroleの凡例で、モデルの実色・3D外観ではありません。', layoutImagePart] : []),
    ...(referenceImagePart ? ['【ユーザーの参考画像】こちらが求める外観の参考資料です。配置図と取り違えず、元の文章を優先してください。', referenceImagePart] : []),
  ];
}
