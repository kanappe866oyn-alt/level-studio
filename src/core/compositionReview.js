import {isGeneratedPrimitive,GENERATED_SURFACES,GENERATED_PRIMITIVES} from './generatedSurface.js';

export const compositionMemberKey=o=>isGeneratedPrimitive(o)||o.role==='prop'&&!o.customModelUrl&&GENERATED_SURFACES.includes(o.surface)&&GENERATED_PRIMITIVES.includes(o.type)?`primitive:${o.role}/${o.type}`:`${o.role}/${o.variant||1}`;

export const COMPOSITION_REVIEW_SCHEMA={type:'array',items:{type:'object',properties:{
  groupIndex:{type:'integer'},layer:{type:'string',enum:['understory','furnishings']},
  fromId:{type:'string'},toId:{type:'string'},gap:{type:'number'},passed:{type:'boolean'},detail:{type:'string'},
},required:['groupIndex','layer','fromId','toId','gap','passed','detail']}};

export function compositionReviewTargets(composition) {
  return (composition?.groups||[]).flatMap((group,groupIndex)=>['understory','furnishings'].flatMap(layer=>{
    const report=group.layers?.[layer],edge=report?.connectionGaps?.[0];
    return edge?[{groupIndex,label:group.label,purpose:group.purpose,layer,...edge,members:report.nearest.filter(m=>[edge.from,edge.to].includes(m.id)).map(({id,widthDepth})=>({id,widthDepth}))}]:[];
  }));
}

// Check the observation, not an aesthetic threshold. The model still judges
// whether this physical separation suits the actual request and this group.
export function validateCompositionReview(checks,composition) {
  const targets=compositionReviewTargets(composition);
  if(checks===undefined&&!targets.length)return [];
  if(!Array.isArray(checks)||checks.length!==targets.length)throw Error(`まとまりの間隔照合が欠落しています。compositionChecksは提示した${targets.length}件を各1回確認してください。`);
  const seen=new Set();
  return checks.map(c=>{
    const index=targets.findIndex(t=>t.groupIndex===c?.groupIndex&&t.layer===c?.layer),t=targets[index];
    if(!t||seen.has(index)||typeof c.passed!=='boolean'||typeof c.detail!=='string'||!c.detail.trim())throw Error('まとまりの間隔照合の対象・判定が不正です。提示したgroupIndex/layerを各1回確認してください。');
    seen.add(index);
    const correctPair=c.fromId===t.from&&c.toId===t.to||c.fromId===t.to&&c.toId===t.from;
    if(!correctPair||!Number.isFinite(c.gap)||Math.abs(c.gap-t.footprintGap)>.005)throw Error(`まとまり${t.groupIndex}/${t.layer}の観測値が不正です。${t.from}と${t.to}の実際の切れ目は${t.footprintGap}mです。このIDと距離を根拠に照合し、数値を変更して合格にしないでください。`);
    return {...c,gap:t.footprintGap};
  });
}

export function compositionReviewPrompt(composition) {
  const targets=compositionReviewTargets(composition);
  return `\n【compositionChecksの必須対象】\n${JSON.stringify(targets)}\ncompositionChecksは上の${targets.length}件だけを各1回出力する。groupIndex/layer/fromId/toId/gapは上の実測をそのまま使う。判定は元の要求と各グループの目的で行う。該当なしなら空配列。\n低い植物を連続した植栽帯として求める場合は、各株の幅・奥行に比べた切れ目を確認する。隙間で別々の小さな島に分かれていれば、そのまま連続した帯と説明して合格にしない。家具や設備を同じ場所のまとまりにする場合も、離れた小物をIDに含めただけでは達成としない。passed=falseのdetailは、どの位置・種類をどう調整すれば目的を満たすか具体的に記す。余白・疎らな展示・独立した植え込み・作業場所の分離等が要求されていれば、その切れ目を許容する理由をdetailへ書きpassed=trueにできる。全グループを一つへ詰めたり同じ距離の閾値を当てたりしない。checksの目標番号とは別のgroupIndexを使う。`;
}

// These bounds are design choices authored by the AI before repair, not new
// quantities attributed to the user. Existing plans without them stay valid.
export function captureCompositionSpacing(groups,objects) {
  const contracts=[],issues=[];
  for(const g of Array.isArray(groups)?groups:[]) {
    if(g?.spacing_layer===undefined&&g?.max_gap===undefined)continue;
    if(typeof g.label!=='string'||!g.label.trim()||!Array.isArray(g.object_ids)){issues.push('間隔を設計する用途グループにはlabelと実物のobject_idsが必要です。');continue;}
    if(!['none','understory','furnishings'].includes(g?.spacing_layer)||!Number.isFinite(g?.max_gap)||g.max_gap<0||g.max_gap>200){issues.push(`用途グループ「${g?.label}」のspacing_layer/max_gapが不正です。layerをnone/understory/furnishingsから選び、隙間mを0〜200で指定してください。`);continue;}
    const span=g.target_span;
    if(span!==undefined&&(!Array.isArray(span)||span.length!==2||!span.every(v=>Number.isFinite(v)&&v>=0&&v<=200))){issues.push(`用途グループ「${g.label}」のtarget_spanは幅・奥行mの数値2個（0〜200）にしてください。`);continue;}
    if(g.spacing_layer==='none')continue;
    const eligible=o=>g.spacing_layer==='understory'?o.role==='plant':['prop','vehicle'].includes(o.role);
    const ids=(Array.isArray(objects)?objects:[]).filter(o=>o&&Array.isArray(g.object_ids)&&g.object_ids.includes(o.id)&&eligible(o)).map(o=>o.id);
    // One eligible member has no pair to space (a single piece, or objects of another layer): nothing to plan or check.
    if(ids.length<2&&!span?.some(v=>v>0))continue;
    if(contracts.some(c=>c.label===g.label)){issues.push(`間隔を設計する用途グループ「${g.label}」のlabelが重複しています。`);continue;}
    const models=new Map();
    for(const o of objects.filter(o=>o&&ids.includes(o.id))){const key=compositionMemberKey(o);models.set(key,(models.get(key)||0)+1);}
    contracts.push({label:g.label,layer:g.spacing_layer,maxGap:g.max_gap,...(span?{targetSpan:[...span]}:{}),ids,models:[...models].map(([key,count])=>({key,count})),source:'AI design'});
  }
  return {contracts,issues};
}

export function inspectCompositionSpacing(contracts,composition) {
  const issues=[];
  for(const c of contracts||[]) {
    const g=composition.groups.find(g=>g.label===c.label);
    if(!g){issues.push(`AIが設計した「${c.label}」のまとまりが欠落しています。同じ用途グループを保持し、要求を満たす配置を直してください。`);continue;}
    if(g.spacingLayer!==c.layer||g.maxGap!==c.maxGap){issues.push(`AIが最初に設計した「${c.label}」のspacing_layer=${c.layer}、max_gap=${c.maxGap}mを保持してください。合格のために目標の距離を増やしたりnoneへ変更したりしないでください。`);continue;}
    const layer=g.layers[c.layer];
    if(c.targetSpan&&(!Array.isArray(g.targetSpan)||g.targetSpan.length!==2||g.targetSpan.some((v,i)=>v!==c.targetSpan[i]))){issues.push(`AIが最初に設計した「${c.label}」のtarget_span=[${c.targetSpan}]mを保持してください。広がりの計画を縮めて合格にしないでください。`);continue;}
    const missing=(c.models||[]).filter(m=>layer.members.filter(o=>o.key===m.key).length<m.count);
    if(missing.length){issues.push(`AIが設計した「${c.label}」から元の実物の種類・数が欠落しています。${missing.map(m=>`${m.key}を${m.count}個以上`).join('、')}を${c.layer}に保持し、物を除外して間隔の照合を通さないでください。これはAIの最初の計画で、ユーザーの明示の個数・禁止条件を優先します。`);continue;}
    if(c.targetSpan?.some(v=>v>0)) {
      const e=layer.localExtents,actual=e?[e[1]-e[0],e[3]-e[2]]:[0,0];
      if(c.targetSpan.some((v,i)=>actual[i]+Math.max(.1,v*.05)<v))issues.push(`AIが設計した「${c.label}」/${c.layer}の実物の広がりは[${actual.map(v=>+v.toFixed(3))}]mで、計画target_span=[${c.targetSpan}]mに届きません。床や樹冠を含めず、この層の実モデルの幅・奥行・間隔から必要な追加位置をplacements等へ具体化してください。計画やモデル実寸を縮めず、明示の個数・禁止・余白・動線を優先してください。`);
    }
    const edge=layer.connectionGaps[0];
    if(edge&&edge.footprintGap>c.maxGap+Math.max(.1,c.maxGap*.05))issues.push(`AIが設計した「${c.label}」/${c.layer}は切れ目を最大${c.maxGap}mにする計画ですが、${edge.from}と${edge.to}の最小接続間隔が${edge.footprintGap}mです。グループ内をつなぐ実物位置を修正してください。計画の最大間隔・元のID・モデル実寸は保持し、離れた別の用途の間や指定の歩く余白は埋めないでください。`);
  }
  return issues;
}

// Only measures convergence against the AI's own plan, never scene beauty.
export function compositionPlanDeviation(contracts,composition) {
  let deviation=0;
  for(const c of contracts||[]) {
    const g=composition.groups.find(g=>g.label===c.label),layer=g?.layers?.[c.layer];
    if(!layer||g.spacingLayer!==c.layer||g.maxGap!==c.maxGap||c.targetSpan&&(!Array.isArray(g.targetSpan)||g.targetSpan.length!==2||g.targetSpan.some((v,i)=>v!==c.targetSpan[i])))return Infinity;
    if((c.models||[]).some(m=>layer.members.filter(o=>o.key===m.key).length<m.count))return Infinity;
    deviation+=Math.max(0,(layer.largestConnectionGap??0)-c.maxGap-Math.max(.1,c.maxGap*.05))/Math.max(1,c.maxGap);
    const e=layer.localExtents,span=e?[e[1]-e[0],e[3]-e[2]]:[0,0];
    for(let i=0;i<2;i++)deviation+=Math.max(0,(c.targetSpan?.[i]??0)-span[i]-Math.max(.1,(c.targetSpan?.[i]??0)*.05))/Math.max(1,c.targetSpan?.[i]??0);
  }
  return deviation;
}
