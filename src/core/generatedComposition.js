import { getBounds, isWalkable, surfaceTop, worldXZ, localXZ, footprintContains } from './spatialGeometry.js';
import { isGeneratedPrimitive } from './generatedSurface.js';
import { getModelInfo } from './modelLibrary.js';
import { describeFootprintSpacing } from './compositionFootprints.js';
import { compositionMemberKey } from './compositionReview.js';
import { localRepairDisabled } from './localRepairSwitch.js';

// Generation-only recovery for unambiguous copy suffix spelling drift. A
// missing reference can use an existing object, never invent or move geometry.
export function recoverCompositionReferences(draft) {
  const objects=Array.isArray(draft?.objects)?draft.objects:[],rationale=draft?.design_rationale;
  if(!rationale)return{draft,changes:[]};
  const ids=new Set(objects.map(o=>o?.id)),aliases=new Map(),changes=[];
  const key=id=>typeof id==='string'?id.replace(/_+copy(\d+)$/,'__copy$1'):id;
  for(const id of ids){const k=key(id);if(!aliases.has(k))aliases.set(k,[]);aliases.get(k).push(id);}
  const resolve=id=>{
    if(ids.has(id)||typeof id!=='string'||!/_+copy\d+$/.test(id))return id;
    const matches=aliases.get(key(id));
    if(matches?.length!==1)return id;
    changes.push({id,reason:'追加モデルの参照表記を実在する一意のIDへ照合',before:{reference:id},after:{reference:matches[0]}});
    return matches[0];
  };
  // More groups than the record holds is a note too long, not a layout fault: the groups naming the most objects are kept (the objects themselves are untouched).
  let listed=rationale.composition_groups;
  if(!localRepairDisabled()&&Array.isArray(listed)&&listed.length>24){
    const keep=new Set(listed.map((g,index)=>({index,size:Array.isArray(g?.object_ids)?g.object_ids.length:0})).sort((p,q)=>q.size-p.size||p.index-q.index).slice(0,24).map(p=>p.index));
    changes.push({kind:'compositionGroupsTrimmed',reason:'composition_groupsが'+listed.length+'件で上限24件を超えたため、物体数の多い24件を残して記録を整えた（物体の配置は変更なし）',before:{count:listed.length},after:{count:24}});
    listed=listed.filter((g,index)=>keep.has(index));
  }
  const groups=Array.isArray(listed)?listed.map(g=>g&&Array.isArray(g.object_ids)?{...g,object_ids:[...new Set(g.object_ids.map(resolve))]}:g):listed;
  const decisions=Array.isArray(rationale.key_decisions)?rationale.key_decisions.map(d=>d&&typeof d==='object'?{...d,object_id:resolve(d.object_id)}:d):rationale.key_decisions;
  return changes.length?{draft:{...draft,design_rationale:{...rationale,composition_groups:groups,key_decisions:decisions}},changes}:{draft,changes};
}

// A group note that names an object the final stage does not hold (a stair rebuilt under a new id, a thing the model dropped) is a stale note, not a layout fault:
// the missing ids are taken out of the note, and a group left with nothing is dropped. No object is touched. Everything else in the record stays as written.
export function pruneMissingCompositionReferences(objects, rationale) {
  const groups = rationale?.composition_groups;
  if (localRepairDisabled() || !Array.isArray(groups) || groups.length > 24) return { rationale, changes: [] };
  const ids = new Set(objects.map(o => o.id)), changes = [], kept = [];
  for (const group of groups) {
    if (!group || !Array.isArray(group.object_ids) || !group.object_ids.length) { kept.push(group); continue; }
    const present = group.object_ids.filter(id => ids.has(id)), missing = [...new Set(group.object_ids.filter(id => !ids.has(id)))];
    if (!missing.length) { kept.push(group); continue; }
    changes.push({ kind: 'compositionReferencesPruned', reason: `composition_groups「${String(group.label || '').slice(0, 30)}」が最終配置に無い物体（${missing.slice(0, 6).join('、')}）を挙げていたため、記録から外した（物体は変更なし）`, before: { ids: missing }, dropped: !present.length });
    if (present.length) kept.push({ ...group, object_ids: present });
  }
  return changes.length ? { rationale: { ...rationale, composition_groups: kept }, changes } : { rationale, changes };
}

// Validate generation-time explanation references. Saved explanations may
// later become historical when the user edits a scene; imports remain valid.
export function inspectCompositionReferences(objects, rationale) {
  const groups = rationale?.composition_groups;
  if (groups === undefined) return [];
  if (!Array.isArray(groups) || groups.length > 24) return ['composition_groupsは最大24件の配列にしてください。既存の物体の配置は保持し、設計理由の形式だけ直してください。'];
  const ids = new Set(objects.map(o => o.id)), issues = [];
  for (const group of groups) {
    if (!group || typeof group.label !== 'string' || !group.label.trim() || typeof group.purpose !== 'string' || !group.purpose.trim() || !Array.isArray(group.object_ids) || !group.object_ids.length || group.object_ids.length > 512 || group.object_ids.some(id => typeof id !== 'string')) {
      issues.push('composition_groupsの各項目にはlabel/purposeと実在する物体IDのobject_idsを記録してください。空間全体なら地面のIDを参照し、説明だけの架空物体を追加しないでください。'); continue;
    }
    const missing = [...new Set(group.object_ids.filter(id => !ids.has(id)))];
    if (missing.length) issues.push(`composition_groups「${group.label}」の ${missing.slice(0, 8).join(', ')} は最終配置にありません。既存の物体のpos/size/rot/variantを保持し、object_idsを実在する物体IDへ直してください。論理的なまとまりの名前を物体IDの代用にせず、参照を満たすための物体追加もしないでください。`);
  }
  return issues;
}

// Descriptive measurements, never a universal beauty score. A sparse garden and
// a packed workshop need different densities; the request decides which is apt.
export function describeGeneratedComposition(objects, { groups = [] } = {}) {
  const ground = objects.find(o => o.role === 'ground');
  const subjects = objects.filter(o => !isWalkable(o) && !['ground', 'landform', 'path', 'corridor', 'platform', 'bridge', 'climb', 'terrain', 'moving_platform', 'fragile', 'spawn', 'goal', 'checkpoint', 'exit', 'light', 'room'].includes(o.role));
  const bounds = subjects.map(o => ({ id: o.id, ...getBounds(o) }));
  let occupied = 0, samples = 0;
  const regions = Array.from({ length: 9 }, (_, index) => ({ column: index % 3, row: Math.floor(index / 3), samples: 0, occupied: 0, ids: new Set() }));
  if (ground) for (let x = 0; x < 32; x++) for (let z = 0; z < 32; z++) {
    const [px, pz] = worldXZ(ground, ((x + .5) / 32 - .5) * ground.size[0], ((z + .5) / 32 - .5) * ground.size[2]);
    const hits = subjects.filter(o => footprintContains(o, px, pz));
    const region = regions[Math.floor(z * 3 / 32) * 3 + Math.floor(x * 3 / 32)];
    samples++; region.samples++;
    if (hits.length) { occupied++; region.occupied++; for (const o of hits) region.ids.add(o.id); }
  }
  const localBounds = list => {
    if (!ground || !list.length) return null;
    const points = list.flatMap(o => [-1, 1].flatMap(x => [-1, 1].map(z => {
      const p = worldXZ(o, x * o.size[0] / 2, z * o.size[2] / 2); return localXZ(ground, ...p);
    })));
    return [Math.min(...points.map(p => p[0])), Math.max(...points.map(p => p[0])), Math.min(...points.map(p => p[1])), Math.max(...points.map(p => p[1]))];
  };
  const round = value => +value.toFixed(3), extent = localBounds(subjects);
  const layerFor = o => o.role==='plant'?'understory':o.role==='tree'?'canopy':['prop','vehicle'].includes(o.role)?'furnishings':['water','lava','pit','rock'].includes(o.role)?'landscape':'structures';
  const layerReports = list => Object.fromEntries(['understory','canopy','furnishings','structures','landscape'].map(layer=>{
    const members=list.filter(o=>subjects.includes(o)&&layerFor(o)===layer);
    let covered=0;
    if(ground&&members.length) for(let x=0;x<32;x++)for(let z=0;z<32;z++){
      const [px,pz]=worldXZ(ground,((x+.5)/32-.5)*ground.size[0],((z+.5)/32-.5)*ground.size[2]);
      if(members.some(o=>footprintContains(o,px,pz)))covered++;
    }
    return [layer,{...describeFootprintSpacing(members),ids:members.map(o=>o.id),members:members.map(o=>({id:o.id,key:compositionMemberKey(o)})),localExtents:localBounds(members)?.map(round)||null,groundFootprintFraction:ground?round(covered/1024):null}];
  }));
  const groupReports = (Array.isArray(groups) ? groups : []).slice(0, 24).map(group => {
    const ids = Array.isArray(group?.object_ids) ? [...new Set(group.object_ids.filter(id => typeof id === 'string'))] : [];
    const members = objects.filter(o => ids.includes(o.id));
    return { label: typeof group?.label === 'string' ? group.label.slice(0, 150) : '', purpose: typeof group?.purpose === 'string' ? group.purpose.slice(0, 500) : '',
      ids: members.map(o => o.id), missingIds: ids.filter(id => !members.some(o => o.id === id)), localExtents: localBounds(members)?.map(round) || null,
      subjectIds: members.filter(o => subjects.includes(o)).map(o => o.id), subjectExtents: localBounds(members.filter(o => subjects.includes(o)))?.map(round) || null,
      spacingLayer:group.spacing_layer??'none',maxGap:group.max_gap??null,targetSpan:group.target_span??null,layers:layerReports(members) };
  });
  const nearest = describeFootprintSpacing(subjects).nearest;
  const models = new Map();
  for (const o of subjects) {
    if (isGeneratedPrimitive(o) || o.customModelUrl) continue;
    const info = getModelInfo(o.role, o.variant), key = `${o.role}/${o.variant}`;
    if (info && !models.has(key)) models.set(key, { key, label: info.label, description: info.description });
  }
  return { subjectCount: subjects.length, primitiveCount: subjects.filter(isGeneratedPrimitive).length,
    footprintFraction: samples ? +(occupied / samples).toFixed(3) : null,
    measurement: '地面のローカル座標32×32点と回転した物体の外接矩形による占有の目安。穴・曲面の隙間を含む。床・地形・道・開始地点は除外。regionsは地面を3×3に計測したデータで、9エリアを作る指示ではない。row=0は地面ローカル-Z、column=0は-X。近傍間隔は外接矩形の水平距離であり、通行幅や機能の判定ではない。低い占有率・余白・偏りだけでは不合格にしない。',
    localExtents: extent?.map(round) || null,
    spanFraction: extent ? [round((extent[1] - extent[0]) / ground.size[0]), round((extent[3] - extent[2]) / ground.size[2])] : null,
    margins: extent ? { negativeX: round(extent[0] + ground.size[0] / 2), positiveX: round(ground.size[0] / 2 - extent[1]), negativeZ: round(extent[2] + ground.size[2] / 2), positiveZ: round(ground.size[2] / 2 - extent[3]) } : null,
    regions: ground ? regions.map(r => ({ column: r.column, row: r.row, footprintFraction: round(r.occupied / r.samples), objectCount: r.ids.size, objectIds: [...r.ids].sort().slice(0, 32), omittedIds: Math.max(0, r.ids.size - 32) })) : [],
    groups: groupReports, nearest, layers:layerReports(subjects),
    spacingMeasurement:'layersはunderstory=低い植栽、canopy=樹冠、furnishings=家具・小物等、structures=壁・建物等。床や道を家具の充填として数えず、木陰の樹冠を下草の連続の証拠にしない。各層のconnectionGapsは実物をつなぐ最小全域木の辺のうち長い順。largestConnectionGapは全員を結ぶのに最低限必要な最大の隙間m。接触を要求する指示や美観スコアではなく、別々の植え込み・作業場所を一つの説明で達成としていないかの照合用。widthDepthは比較用の実寸。穴・葉の透過・X/Z傾斜は近似。全体の構成と各用途グループの層を区別し、意図した余白や離れた別グループを不合格にしない。',models: [...models.values()],
    extents: bounds.length ? [Math.min(...bounds.map(b => b.minX)), Math.max(...bounds.map(b => b.maxX)), Math.min(...bounds.map(b => b.minZ)), Math.max(...bounds.map(b => b.maxZ))] : null };
}

export function inspectGeneratedSupport(objects, { allowFloating = false } = {}) {
  if (allowFloating) return [];
  const parts = objects.filter(isGeneratedPrimitive), floors = objects.filter(isWalkable);
  const solids = objects.filter(o => !isGeneratedPrimitive(o) && ['wall', 'building', 'tower', 'cover', 'rock', 'barrier'].includes(o.role));
  const bounds = o => { const b = getBounds(o); return { ...b, minY: b.minY ?? o.pos[1] - o.size[1] / 2, maxY: b.maxY ?? o.pos[1] + o.size[1] / 2 }; };
  const boxes = new Map([...parts, ...solids].map(o => [o.id, bounds(o)]));
  const touches = (a, b) => ['X', 'Y', 'Z'].every(axis => Math.min(a[`max${axis}`], b[`max${axis}`]) >= Math.max(a[`min${axis}`], b[`min${axis}`]) - .08);
  const grounded = o => {
    const b = boxes.get(o.id);
    return floors.some(f => [[o.pos[0], o.pos[2]], [b.minX, b.minZ], [b.minX, b.maxZ], [b.maxX, b.minZ], [b.maxX, b.maxZ]].some(([x, z]) => {
      const top = surfaceTop(f, x, z); return Number.isFinite(top) && b.minY <= top + .12 && b.maxY >= top - .12;
    })) || solids.some(s => touches(b, boxes.get(s.id)));
  };
  const remaining = new Set(parts.map(o => o.id)), byId = new Map(parts.map(o => [o.id, o])), issues = [];
  while (remaining.size) {
    const queue = [remaining.values().next().value], component = []; remaining.delete(queue[0]);
    for (let i = 0; i < queue.length; i++) {
      const id = queue[i]; component.push(byId.get(id));
      for (const other of remaining) if (touches(boxes.get(id), boxes.get(other))) { queue.push(other); remaining.delete(other); }
    }
    if (!component.some(grounded)) issues.push(`${component.map(o => o.id).slice(0, 6).join(', ')}: 生成部材のまとまりが床・支持構造から離れています。根元を床へ接地し、他の部材はattachmentで接続してください。`);
  }
  return issues;
}
