import { GENERATION_ASSEMBLY_PROMPT } from './generationAssembly.js';
import { TERRAIN_DESIGN_PROMPT } from './terrainDesign.js';
import { REPEATED_MODEL_PLACEMENT_PROMPT } from './repeatedModelPlacement.js';
import { PLACE_DESIGN_PRINCIPLES } from './placeDesignPrinciples.js';
import { CONNECTION_PROMPT } from './connectionSchema.js';
import { connectionsDisabled } from './localRepairSwitch.js';

// Initial paired design and later repairs need the same geometry instructions.
// The first draft is already returned with the brief, before requestDraft runs.
export function generationDesignInstructions(basePrompt) {
  return [basePrompt, PLACE_DESIGN_PRINCIPLES, ...(connectionsDisabled() ? [] : [CONNECTION_PROMPT]), ...[GENERATION_ASSEMBLY_PROMPT, TERRAIN_DESIGN_PROMPT, REPEATED_MODEL_PLACEMENT_PROMPT].filter(p => !basePrompt.includes(p)), '【実寸から帯や列を展開する】規則のある小さな植栽帯や家具の列ではplacement_grid={rows,columns,step_width,step_depth,yaw,row_offset}も使える。元のposが行0列0の1個。rows×columns個（元を含み2〜65個）になる。列の中心間隔step_widthと行の中心間隔step_depthはモデルの幅・奥行と株間/通行の用途から決める。奇数行だけrow_offset分ずらせる。個数を増やす軸の間隔は必ず正にする（columns>1ならstep_width>0、rows>1ならstep_depth>0。個数が1の軸の間隔は0でよい）。yaw=0ではcolumnsがワールドの+X方向、rowsが+Z方向に並ぶので、柵や列を一直線に置くときは並べる向きの軸だけ個数を増やす（+X方向の辺: rows=1・columns=個数・step_width=部品の長さ、+Z方向の辺: columns=1・rows=個数・step_depth=部品の長さ・yaw=0）。部品自体の向きはrotで長辺をその方向へ合わせる。並びの向きyawで地面上を回転し、モデル自体の向きはrotを保つ。placementsは空にし、帯の位置・行列数・長さ・奥行きはAIが今回の要求から決める。大きい床全体を一律に埋めず、用途別のまとまりに必要な場合だけ使う。単体展示・明示の少数・禁止・動線は優先。修正では展開済みの各IDを個別objectsで保持し、placement_gridを再適用して増殖しない。'].join('\n');
}
