import { localRepairDisabled } from './localRepairSwitch.js';
export const GENERATED_SURFACES = ['paving', 'stucco', 'brick', 'metal', 'wood', 'concrete', 'grass', 'soil'];
export const FLOOR_FINISH_MODULE = 'stage_shell_floor_finish';
export const GENERATED_PRIMITIVES = ['box', 'cylinder', 'sphere', 'cone', 'extrusion'];
export const GENERATED_SURFACE_COLORS = { paving: '#b6b1a4', stucco: '#dedbd3', brick: '#a66d55', metal: '#88939e', wood: '#98704a', concrete: '#aaa9a3', grass:'#ffffff',soil:'#ffffff' };
export const NATURAL_SURFACE_TEXTURES={grass:'/ground/mat_1.jpg',soil:'/ground/mat_2.jpg'};
const roles = new Set(['ground', 'wall', 'platform', 'corridor', 'bridge', 'climb', 'prop', 'path']);

export function isGeneratedPrimitive(object) {
  return object.role === 'prop' && !object.customModelUrl && GENERATED_PRIMITIVES.includes(object.type) && object.spatialAppearance?.moduleId === 'direct_generation';
}

// A material (surface) belongs to a box the model builds. Given to a shipped model (a building, tree, rock, vehicle, tower) it cannot apply,
// and the whole stage used to be sent back for it. The model is kept as it was chosen and the value is dropped, with the reason recorded.
const SURFACE_FREE=new Set(['spawn','goal','checkpoint','exit']);
export function dropSurfaceFromModels(draft){
  if(localRepairDisabled()||!Array.isArray(draft?.objects))return{draft,changes:[]};
  const changes=[];
  const objects=draft.objects.map(o=>{
    if(!o||typeof o!=='object'||o.surface===undefined||o.customModelUrl||roles.has(o.role)||SURFACE_FREE.has(o.role))return o;
    const {surface,...kept}=o;
    changes.push({id:o.id,kind:'surfaceDroppedFromModel',reason:o.role+'（'+(o.name||o.id)+'）は収録モデルの役で材質(surface='+surface+')を持てないため、surfaceを外して選んだモデルをそのまま使う',before:{surface},after:{}});
    return kept;
  });
  return changes.length?{draft:{...draft,objects},changes}:{draft,changes};
}

// An AI-authored primitive keeps its dimensions; selecting wood cannot turn a
// shipped building or natural model into a box or replace its authored materials.
export function generatedSurfaceAppearance(object) {
  if (object.surface === undefined) return null;
  if (!GENERATED_SURFACES.includes(object.surface)) throw new Error('surfaceは対応する材質名を指定してください。');
  // These are coloured gameplay markers, not material-bearing construction.
  // A redundant valid surface must not turn one into a physical obstacle.
  if (['spawn', 'goal', 'checkpoint', 'exit'].includes(object.role) && !object.customModelUrl) return null;
  const shapeAllowed = object.type === 'box' || object.role === 'prop' && GENERATED_PRIMITIVES.includes(object.type) || object.role === 'path' && object.type === 'spline';
  if (!roles.has(object.role) || !shapeAllowed || object.customModelUrl) throw new Error(`surfaceは床・壁等の箱形状、またはpropのbox/cylinder/sphere/cone/extrusion部材に指定できます。現在はrole=${object.role},type=${object.type}です。設備・彫刻・門の輪郭・柱・操作盤等の物理部材ならrole=propへ修正してsurfaceと形状を保持してください。objective/switch/spawn等はゲーム用マーカーであり物理部材ではありません。建物・植生の既存モデルにはsurfaceを使えません。`);
  return { version: 1, style: 'harbor', surface: object.surface, district: 'neutral', category: 'structure', moduleId: 'direct_generation' };
}
