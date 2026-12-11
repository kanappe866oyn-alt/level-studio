import LIBRARY from '../data/model_library.json' with { type: 'json' };
import { localRepairDisabled } from './localRepairSwitch.js';
import {GENERATED_SURFACES} from './generatedSurface.js';

export const LEGACY_MODEL_INFO={
 'prop/1':{label:'既存の本棚',description:'従来収録の本棚。新しい本棚モデルとは実寸と形が異なる。',family:'bookcase',category:'storage',aliases:['本棚','書棚'],pack:'legacy',tags:['室内','収納']},
 'prop/2':{label:'本',description:'従来収録の本のまとまり。幅約0.71m・奥行約0.59mのため、単冊の小さな本として縮めず実寸で天板への収まりを確認する。',family:'book',category:'desktop',aliases:['書籍'],pack:'legacy',tags:['室内','資料','読書']},
};
export const getModelInfo = (role, variant = 1) => LIBRARY[`${role}/${variant}`] || LEGACY_MODEL_INFO[`${role}/${variant}`] || null;

export function inspectRequestedVegetationTextures(objects,request=''){
  const clauses=String(request).split(/[。！？\n]/).filter(c=>/テクスチャ/.test(c)&&/葉|樹皮|花弁/.test(c)&&!/テクスチャ.{0,10}(?:不要|使わない|使わず|なし)/.test(c));
  if(!clauses.length)return [];
  const inspectTree=clauses.some(c=>/葉|樹皮/.test(c)),inspectPlant=clauses.some(c=>/葉|花弁/.test(c));
  return objects.filter(o=>!o.customModelUrl&&!o.spatialAppearance&&(o.role==='tree'&&inspectTree||o.role==='plant'&&inspectPlant)).flatMap(o=>{
    const info=getModelInfo(o.role,o.variant);if(!info||info.imagesEmbedded>0)return [];
    const alternatives=Object.entries(LIBRARY).filter(([,m])=>m.family===info.family&&m.imagesEmbedded>0).map(([key])=>key);
    return [`${o.id}: 葉・樹皮・花弁の元のテクスチャを使う指定がありますが、${o.role}/${o.variant}（${info.label}）は埋込画像を持ちません。${alternatives.length?`同じ種類の画像付き候補: ${alternatives.join(', ')}。`:''}名指しモデル・個数は守り、画像のない単色の形を元のテクスチャ付きと説明しないでください。`];
  });
}

const nativeNames = Object.entries({...LEGACY_MODEL_INFO,...LIBRARY});
function primaryNameMatches(role,name) {
  if(typeof name!=='string')return [];
  name=name.normalize('NFKC').trim().toLowerCase();
  const aliasCheck=['prop','objective','switch'].includes(role);
  const matches=nativeNames.flatMap(([key,model])=>(aliasCheck?[model.label,...(model.aliases||[])]:[model.label]).map(alias=>alias.normalize('NFKC').trim().toLowerCase()).filter(alias=>{
    if(!(aliasCheck?(alias.length>1||name===alias)&&name.includes(alias):name===alias))return false;
    const after=name.slice(name.lastIndexOf(alias)+alias.length);
    // A suffix such as "ベンチ シェルター前" describes the bench's location,
    // not a request to turn that bench into a shelter.
    return !/^(?:の)?(?:手前|付近|近く|前|横|脇|後ろ|背後|下|奥)(?:側)?[）)\]】\s]*$/.test(after);
  }).map(alias=>({key,model,alias,length:alias.length,end:name.lastIndexOf(alias)+alias.length})));
  const end=Math.max(0,...matches.map(m=>m.end)),ending=matches.filter(m=>m.end===end),longest=Math.max(0,...ending.map(m=>m.length));
  return ending.filter(m=>m.length===longest);
}

// A common conflicting output selects the right measured GLB and its exact
// name but also supplies surface=wood, turning it into a box. Resolve only an
// explicit request to use shipped models, never a requested custom assembly.
export function recoverRequestedNativeModels(draft,request='') {
  const unchanged={draft,changes:[]};
  const nativeUse=String(request).split(/[。！？\n]/).some(c=>/(?:収録|既存|用意済み)(?:の)?(?:3D)?モデル.{0,40}(?:使う|使って|使います|利用する|利用して|活かす|活かし|保持する|保持し|保つ)/.test(c)&&!/使わない|使わず|使いません|使用しない|利用しない|用いない|不要|いけない/.test(c));
  if(!Array.isArray(draft?.objects)||!nativeUse||/部材|基本形状|プリミティブ|自作|箱を|円柱を|押出し/.test(request))return unchanged;
  const changes=[];
  const objects=draft.objects.map(o=>{
    if(o?.role!=='prop'||o.type!=='box'||typeof o.name!=='string'||!o.name.trim()||o.customModelUrl||o.attachment||o.profile?.outline||o.material!==0||!GENERATED_SURFACES.includes(o.surface)||o.spatialAppearance?.moduleId==='direct_generation')return o;
    const info=getModelInfo(o.role,o.variant);
    const names=primaryNameMatches(o.role,o.name);
    if(!info||/ではない|じゃない|でなく|不要|風|脚|天板|座面|部材|支柱|模型|土台/.test(o.name)||new Set(names.map(m=>m.model.family)).size!==1||!names.some(m=>m.key===`${o.role}/${o.variant}`))return o;
    const {surface,terrainProfile,surfaceY,...native}=o;
    changes.push({id:o.id,reason:'収録モデルの明示要求と一致するモデル名・番号を保持し、GLBを箱へ変える冗長指定を除外',before:{surface,terrainProfile,surfaceY},after:{key:`${o.role}/${o.variant}`,material:0}});
    return native;
  });
  return changes.length?{draft:{...draft,objects},changes}:unchanged;
}
// A role that has no model of its own (light), or whose catalogue has no such number (a "vehicle" 99), given a catalogue
// prop's number and that prop's name ("街灯", variant 69; "自転車", variant 99) draws as a pale slab or the wrong model at
// the prop's size. The number and the name agree on the prop, so the role is corrected to it.
const MODEL_ROLES = new Set(['light', ...Object.keys(LIBRARY).map(key => key.split('/')[0]).filter(role => role !== 'prop')]);
export function recoverMislabelledNativeRole(draft) {
  const unchanged = { draft, changes: [] };
  if (!Array.isArray(draft?.objects)) return unchanged;
  const changes = [];
  const objects = draft.objects.map(o => {
    if (!MODEL_ROLES.has(o?.role) || o.type !== 'box' || !(o.variant > 1) || (o.role !== 'light' && getModelInfo(o.role, o.variant)) || o.customModelUrl || o.attachment || typeof o.name !== 'string') return o;
    if (!getModelInfo('prop', o.variant) || !primaryNameMatches('prop', o.name).some(m => m.key === `prop/${o.variant}`)) return o;
    changes.push({ id: o.id, reason: '番号と名前が収録prop/' + o.variant + 'を指すため、' + (o.role === 'light' ? 'モデルの無いlight役' : o.role + '役にその番号のモデルは無く、' + o.role + '役') + 'をpropへ修正', before: { role: o.role }, after: { role: 'prop', key: `prop/${o.variant}` } });
    return { ...o, role: 'prop', material: 0 };
  });
  return changes.length ? { draft: { ...draft, objects }, changes } : unchanged;
}
// A catalogue model whose own name says it is another model (a "背なしベンチ" given the backed park bench, a "potted plant" given a fern):
// the object is swapped for the model its name points to, in the same role. Position, facing and everything else stay.
// A name that matches nothing, or a different role (a goal marker), is left to the normal check.
export function recoverMismatchedNativeModel(draft) {
  const unchanged = { draft, changes: [] };
  if (localRepairDisabled() || !Array.isArray(draft?.objects)) return unchanged;
  const changes = [];
  const objects = draft.objects.map(o => {
    if (!o || typeof o !== 'object' || o.customModelUrl || o.surface || o.attachment || typeof o.name !== 'string' || !Number.isInteger(o.variant)) return o;
    const check = inspectNativeModelSelection([o]).checks[0];
    if (!check || check.passed) return o;
    const keys = check.alternatives.map(key => key.split('/')).filter(([role, variant]) => role === o.role && Number.isInteger(Number(variant)) && Number(variant) !== o.variant);
    if (!keys.length) return o;
    const variant = Number(keys[0][1]);
    changes.push({ id: o.id, kind: 'nativeModelMixupFixed', reason: '名前（' + o.name + '）に合う収録モデルは' + o.role + '/' + variant + '（' + check.expected + '）で、選ばれた' + check.actual + 'ではないため、名前に合うモデルへ入れ替え（位置・向きはそのまま）', before: { key: o.role + '/' + o.variant }, after: { key: o.role + '/' + variant, material: 0 } });
    return { ...o, variant, material: 0 };
  });
  return changes.length ? { draft: { ...draft, objects }, changes } : unchanged;
}
export function isExactNativeModelReference(role, text) {
  const normalize = value => String(value || '').normalize('NFKC').trim().toLowerCase();
  const wanted = normalize(text);
  return Object.entries(LIBRARY).some(([key, info]) => key.startsWith(`${role}/`) && [info.label, ...(info.aliases || [])].some(name => normalize(name) === wanted));
}
export function isNativeModelSupport(o) {
  return o.role === 'prop' && !o.customModelUrl && !o.surface && o.spatialAppearance?.moduleId !== 'direct_generation' && !!getModelInfo(o.role, o.variant)?.supportTriangles?.length;
}
// Where the supporting top is, as a fraction of the model's height. A workbench with a pegboard behind it has its top part-way up.
export function modelSupportFraction(o) {
  const fraction = getModelInfo(o.role, o.variant)?.supportHeight;
  return Number.isFinite(fraction) && fraction > 0 && fraction <= 1 ? fraction : 1;
}
export function modelSupportContains(o, x, z) {
  const p = [x / o.size[0], z / o.size[2]];
  return getModelInfo(o.role, o.variant)?.supportTriangles?.some(tri => {
    const sides = tri.map((a, i) => { const b = tri[(i + 1) % 3]; return (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]); });
    return sides.every(v => v >= -1e-7) || sides.every(v => v <= 1e-7);
  }) || false;
}

// Obvious furniture substitutions can be rejected without trusting the names
// the model assigns to objects. Ambiguous mixed names remain semantic review.
export function inspectNativeModelSelection(objects) {
  const known = nativeNames;
  const checks = [];
  for (const o of objects) {
    if (o.customModelUrl || o.surface || o.spatialAppearance?.moduleId === 'direct_generation') continue;
    const best = primaryNameMatches(o.role,o.name);
    if (!best.length || new Set(best.map(m => m.model.family)).size !== 1) continue;
    const chosen = known.find(([key]) => key === `${o.role}/${o.variant || 1}`)?.[1], family = best[0].model.family;
    // The word the name matched is the chosen model's own noun ("公園ベンチ" for a park bench, matched by the plain "ベンチ" of another model): any bench will do. A word that is not its noun ("デスク" for a desk lamp) still fails.
    const sameKind = !!chosen && best.some(m => [chosen.label, ...(chosen.aliases || [])].some(text => String(text).normalize('NFKC').trim().toLowerCase().endsWith(m.alias)));
    checks.push({ id: o.id, expected: best[0].model.label, actual: chosen?.label || `${o.role}/${o.variant || 1}`, passed: chosen?.family === family || sameKind, alternatives: [...new Set(best.map(m => m.key))] });
  }
  return { checks, issues: checks.filter(c => !c.passed).map(c => `${c.id}: 名前は${c.expected}ですが実際のモデルは${c.actual}です。名前だけで代用せず、一覧の${c.alternatives.join(' / ')}から対応モデルを選び、material=0、surfaceなしで配置してください。`) };
}
