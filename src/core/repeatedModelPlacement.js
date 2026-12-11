import { getModelDefault, usesNativeSizing } from './modelCatalog.js';

export const REPEATED_MODEL_PLACEMENT_PROMPT = '【複数の実モデルの出力】objectsの1行は実物1個。nameに「株群」「6株の花壇」等と書いても数は増えない。サイズの拡大も個数の代用にならない。同じ設定の実GLBを複数位置に使う場合は、最初の1個をobjectsへ記載し、残りはそのplacements:[{pos:[x,y,z],rot:[rx,ry,rz]},...]にまとめる。元の1個＋追加位置数が実際の個数。単体や床・基本形状はplacements:[]。必要な個数・位置・向きは今回の指示と実寸から設計し、定数の配置・個数やランダムな散布へ固定しない。花壇や低木帯などのまとまりは実モデルの幅と必要な範囲から株数と間隔を設計し、小さな1株だけを広い床へ離して置いた説明で代用しない。composition_groupsでは元IDを指定すれば追加分も照合する。色・支持先・向きの対象が異なる物は別のobjectsにする。GLBにはterrainProfileやsurfaceYを指定せず、必要なら接地先の床をsupportIdへ指定する。';

// The commonest slip is a count on one axis and the spacing on the other (a fence line of columns=11 with only step_depth set),
// which would stack every copy on one spot. Name the axes so the repair can fix it.
const gridAxisHint=grid=>{
  if(!grid||!Number.isInteger(grid.rows)||!Number.isInteger(grid.columns))return '';
  const flat=[grid.columns>1&&grid.step_width===0&&`columns=${grid.columns}なのにstep_width=0`,grid.rows>1&&grid.step_depth===0&&`rows=${grid.rows}なのにstep_depth=0`].filter(Boolean);
  return flat.length?` ${flat.join('、')}のため、全部が同じ位置に重なります。個数を増やす軸の間隔を正にしてください（columnsはstep_width、rowsはstep_depth）。yaw=0ではcolumnsはワールドの+X方向、rowsは+Z方向へ並びます。+Z方向の一直線ならrows=個数・columns=1・step_depth=部品の長さ・step_width=0・yaw=0にし、部品の向きはrotで合わせてください。`:'';
};

// Extra positions are accepted for a catalogue model of fixed size (a fence part, a tower, a tree) and refused for a basic shape
// or a floor: a stage object that is one of the former keeps its placements and is expanded later; only the latter needs a redraw.
export const canRepeatNativeModel = o => !!o && usesNativeSizing(o.role, o.variant) && !!getModelDefault(o.role, o.variant) && !o.surface && !o.profile && !o.customModelUrl;

// Compact syntax for AI-specified positions, never a themed scatter preset.
// The base object is the first instance; every extra position is explicit.
export function expandRepeatedModelPlacements(draft) {
  if (!Array.isArray(draft?.objects) || !draft.objects.some(o => o?.placements !== undefined || o?.placement_grid !== undefined || o?.repeat_mode !== undefined)) return { draft, changes: [], issues: [] };
  const occupiedIds = new Set(draft.objects.map(o => o?.id)), expansion = new Map(), objects = [], changes = [], issues = [];
  const vector = v => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite);
  const prepared=draft.objects.map(object=>{
    if(object?.repeat_mode!==undefined){
      const mode=object.repeat_mode,grid=object.placement_grid!=null,manual=Array.isArray(object.placements)&&object.placements.length>0;
      if(!['single','grid','manual'].includes(mode)||mode==='single'&&(grid||manual)||mode==='grid'&&(!grid||manual)||mode==='manual'&&(grid||!manual))issues.push(`${object.id}: repeat_mode=${mode}と追加位置が一致しません。singleは追加なし、gridはplacement_grid必須/placements空、manualはplacements必須/placement_grid=nullにしてください。`);
      const {repeat_mode:_mode,...rest}=object;object=rest;
    }
    if(object?.placement_grid===undefined)return object;
    const {placement_grid:grid,...base}=object;
    if(grid===null)return base;
    const count=grid?.rows*grid?.columns;
    if(!grid||!Number.isInteger(grid.rows)||!Number.isInteger(grid.columns)||grid.rows<1||grid.columns<1||count<2||count>65||!['step_width','step_depth','yaw','row_offset'].every(k=>Number.isFinite(grid[k]))||grid.step_width<0||grid.step_depth<0||grid.step_width>200||grid.step_depth>200||Math.abs(grid.row_offset)>200||grid.columns>1&&grid.step_width===0||grid.rows>1&&grid.step_depth===0||!vector(base.pos)||!vector(base.rot)||base.placements!==undefined&&(!Array.isArray(base.placements)||base.placements.length)){
      issues.push(`${base.id}: placement_gridは元の1個を含む2〜65個の実モデル配列です。rows/columnsは正の整数、step_width/step_depthは実寸から決めた正の間隔m、yaw/row_offsetは有限数。placementsの追加位置とは併用しないでください。${gridAxisHint(grid)}`);return base;
    }
    const lay=yaw=>{
      const c=Math.cos(yaw),s=Math.sin(yaw),list=[];
      for(let row=0;row<grid.rows;row++)for(let column=0;column<grid.columns;column++){
        if(!row&&!column)continue;
        const x=column*grid.step_width+(row%2)*grid.row_offset,z=row*grid.step_depth;
        list.push({pos:[base.pos[0]+c*x+s*z,base.pos[1],base.pos[2]-s*x+c*z],rot:[...base.rot]});
      }
      return list;
    };
    let placements=lay(grid.yaw);
    // A turn the wrong way round (yaw=+90° is toward -Z, not +Z) sends a line off the floor: if that happens, and the line laid the
    // other way stays on it, it is laid the other way. A line that fits as written, or fits neither way, is never touched.
    const floors=draft.objects.filter(o=>o?.role==='ground'&&o.type==='box'&&vector(o.pos)&&Array.isArray(o.size)&&Math.abs(o.rot?.[1]||0)<.01);
    const onFloor=p=>floors.some(g=>Math.abs(p[0]-g.pos[0])<=g.size[0]/2+1e-6&&Math.abs(p[2]-g.pos[2])<=g.size[2]/2+1e-6);
    if(floors.length&&vector(base.pos)&&onFloor(base.pos)&&!placements.every(p=>onFloor(p.pos))){
      const other=lay(grid.yaw+Math.PI);
      if(other.every(p=>onFloor(p.pos))){placements=other;changes.push({id:base.id,reason:'並びの向きyawでは地面の外へ出るが、逆向きなら地面の内側に収まるため、逆向きに並べた（個数・間隔・元の位置は変更なし）',before:{yaw:grid.yaw},after:{yaw:grid.yaw+Math.PI}});}
    }
    return{...base,placements};
  });
  if(issues.length)return{draft,changes:[],issues};
  for (const object of prepared) {
    if (object?.placements === undefined) { objects.push(object); continue; }
    if (Array.isArray(object.placements) && object.placements.length === 0) { const { placements: _placements, ...base } = object; objects.push(base); continue; }
    if (!usesNativeSizing(object.role, object.variant) || !getModelDefault(object.role, object.variant) || object.surface || object.profile || object.customModelUrl || !Array.isArray(object.placements) || object.placements.length > 64 || !vector(object.pos) || !vector(object.rot)) {
      issues.push(`${object.id}: placementsは一覧にある実GLBの追加配置にだけ使えます。基本形状や床には指定せず、追加位置は最大64個にしてください。`); continue;
    }
    const { placements, ...base } = object, copies = [base], ids = [base.id];
    const poses = new Set([JSON.stringify([base.pos, base.rot])]);
    for (let i = 0; i < placements.length; i++) {
      const placement = placements[i], id = `${base.id}__copy${i + 1}`;
      if (!placement || !vector(placement.pos) || !vector(placement.rot) || occupiedIds.has(id)) { issues.push(`${base.id}: placements[${i}]の位置・回転または展開先IDが不正です。pos/rotは有限数3個、ID ${id} は他のobjectsに使わないでください。`); continue; }
      const pose = JSON.stringify([placement.pos, placement.rot]);
      if (poses.has(pose)) { issues.push(`${base.id}: placements[${i}]が同じ位置・回転を重複指定しています。元の1個を追加位置へ重ねないでください。`); continue; }
      poses.add(pose); occupiedIds.add(id); ids.push(id);
      copies.push({ ...base, id, pos: [...placement.pos], rot: [...placement.rot] });
    }
    objects.push(...copies); expansion.set(base.id, ids);
    changes.push({ id: base.id, reason: 'AIが明示した実モデルの追加位置を展開', before: { compactObjects: 1, additionalPositions: placements.length }, after: { objects: copies.length } });
  }
  if (expansion.size && objects.length > 512) issues.push('追加配置の展開後は最大512物体にしてください。元の指示の個数は保持し、不要な装飾を減らしてください。');
  if (issues.length) return { draft, changes: [], issues };
  const rationale = draft.design_rationale;
  const groups = Array.isArray(rationale?.composition_groups) ? rationale.composition_groups.map(group => group && typeof group === 'object' ? ({ ...group,
    object_ids: Array.isArray(group.object_ids) ? [...new Set(group.object_ids.flatMap(id => expansion.get(id) || [id]))] : group.object_ids }) : group) : null;
  return { draft: { ...draft, objects, ...(groups ? { design_rationale: { ...rationale, composition_groups: groups } } : {}) }, changes, issues: [] };
}
