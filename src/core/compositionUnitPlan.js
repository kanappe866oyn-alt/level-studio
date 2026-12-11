import {COMPOSITION_UNIT_ROLES,isCompositionUnitNative} from './compositionUnits.js';
import {canRepeatNativeModel} from './repeatedModelPlacement.js';
import {getModelDefault} from './modelCatalog.js';
import {selectModelContext} from './modelSelectionContext.js';
import {getModelInfo,isNativeModelSupport,modelSupportFraction} from './modelLibrary.js';
import {getNativeModelOrientation} from './nativeModelFacing.js';
import {GENERATED_SURFACES} from './generatedSurface.js';

const number={type:'number'},string={type:'string'};
const vector=(length,description)=>({type:'array',items:number,description:`${description}。数値${length}個`});
const coverage={type:'object',properties:{
  mode:{type:'string',enum:['single','area'],description:'singleは実物1個。areaは同じ実モデルで指定した幅・奥行を満たす複数列の帯。株数の計算は実寸からアプリが行う'},
  width:{type:'number',description:'areaが埋める長方形の幅m（ユニットローカルX）。外周の輪郭ではなく内側を埋める。庭全体でなく帯の長さと厚みを区別する。singleは0'},
  depth:{type:'number',description:'areaが埋める長方形の奥行m（ユニットローカルZ）。外周の帯なら庭全体の奥行でなく帯そのものの厚みを指定。singleは0'},
  gap_width:{type:'number',description:'隣り合う実物の縁間の隙間m。0以上。幅は実モデルから計算される。singleは0'},
  gap_depth:{type:'number',description:'行の間の実物の縁間の隙間m。0以上。singleは0'},
  stagger:{type:'boolean',description:'areaの奇数行を半株間ずらす。不要/単体はfalse'},
},required:['mode','width','depth','gap_width','gap_depth','stagger']};

export function compositionUnitSchema(modelKeys,requiredAnchorIds=[]){
  return {type:'object',properties:{overall_intent:string,spatial_plan:string,capacity_plan:{type:'string',description:'用途と床の実寸から選んだ作業席/設備等の規模と配置範囲の理由。人数未指定ならAIの設計仮定と明記し、ユーザー指定人数にしない'},ground_surface:{type:'string',enum:['preserve',...GENERATED_SURFACES],description:'地面の仕上げだけを選ぶ。草地grass、土soil、石舗装paving、室内の床wood等。地面の位置・寸法は固定。植栽の庭を理由なく全面舗装しない'},ground_color:{type:'string',description:'natural=選んだ材質本来の色（木は木の茶色、草/土の画像はその色）。通常はnatural。preserve=前の色を保持。HEX=意図して塗装する色。#ffffffは白い塗装であり、木目を茶色にする指定ではない。ユーザーの色指定を優先'},tradeoffs:{type:'array',items:string},
    anchor_updates:{type:'array',...(requiredAnchorIds.length?{minItems:1}:{}),description:`道や壁の初期案に欠落や不正がある場合だけ、同じIDの実形状を出し直す。新しい道等も可能。地面・建物・カスタム形状は更新不可。${requiredAnchorIds.length?`今回必ず出し直すID: ${requiredAnchorIds.join(', ')}`:'変更不要なら空配列'}`,items:{type:'object',properties:{
      id:string,name:string,role:{type:'string',enum:['wall','path','corridor','platform','bridge']},type:{type:'string',enum:['box','spline']},pos:vector(3,'世界の中心位置'),size:vector(3,'幅・高さ・奥行m。pathの先頭は道幅'),rot:vector(3,'回転ラジアン'),surface:{type:'string',enum:['preserve',...GENERATED_SURFACES]},points:{type:'array',items:vector(3,'splineの世界座標の制御点。boxは空配列')},
    },required:['id','name','role','type','pos','size','rot','surface','points']}},
    units:{type:'array',items:{type:'object',properties:{
      id:{type:'string',description:'英数字とアンダースコアの一意なID'},label:string,purpose:string,
      min_assemblies:{type:'integer',description:'この用途へ今回割り当てる完成した組の最低数1〜32。一組の部材数ではない。共同作業の規模を決めてから数を記入し、placementsまたはfit_unitsで実物化する。初めの数を下げて修正を通すことはできない。ユーザー指定人数ではなくAIの設計仮定。唯一の設備・一本の木・一つの休憩場所・member.coverageで作る花壇は1'},
      spacing_layer:{type:'string',enum:['none','understory','furnishings']},max_gap:{type:'number',description:'この場所の実物の縁間の最大の切れ目m。noneでは間隔検査の対象外なので通常0'},
      target_span:vector(2,'この単位の実物に必要な最小幅・奥行m（地面ローカルX/Z）。床・樹冠・作業余白は含めない。別の場所や単体なら[0,0]/spacing_layer=none'),
      placement_region:{type:'object',properties:{mode:{type:'string',enum:['manual','fit_units'],description:'manualはplacementsへ明示した組だけ。fit_unitsは机+椅子+機器等の一組全体を範囲内に複製する。member.coverage=areaで既に花壇を埋める場合はmanualを使い、二重に反復しない'},width:{type:'number',description:'fit_unitsで複製する組全体に割り当てた範囲の幅m。manualは0'},depth:{type:'number',description:'fit_unitsで複製する組全体に割り当てた範囲の奥行m。manualは0'},gap_width:{type:'number',description:'隣の組の実物の縁間に残す幅m。椅子を含む組の間の通路/作業余白。manualは0'},gap_depth:number,stagger:{type:'boolean'}},required:['mode','width','depth','gap_width','gap_depth','stagger']},
      placements:{type:'array',description:'同じ用途の単位を置く世界座標。1箇所でも1項目必須。各場所の向き・支持面の高さは用途と動線から決める',items:{type:'object',properties:{position:vector(3,'[世界X,足元の床高,世界Z]m。Yは中心ではなく床高'),yaw:{type:'number',description:'単位全体のY回転ラジアン'}},required:['position','yaw']}},
      members:{type:'array',description:'同じ場所で関係を持つ実モデル。植栽なら花・低木・下草の層、制作場所なら机・椅子・机上機器等。種類ごとに別の遠い場所へ分けて同じ用途の代用にしない',items:{type:'object',properties:{
        id:{type:'string',description:'単位内で一意な英数字/アンダースコアID'},name:string,
        model_key:{type:'string',enum:[...modelKeys]},
        position:vector(3,'単位原点からの[ローカルX,下面の高さ,Z]m。Yはモデル中心ではない。机上物はsupport_memberも指定'),
        yaw:{type:'number',description:'単位内のY回転ラジアン。正面+Z等のモデルの向きを読む'},
        support_member:{type:'string',description:'載せる机・テーブル等の同じ単位内の単体member.id。足元の床へ置くなら空文字。天板の高さへアプリが接地する'},
        facing_member:{type:'string',description:'正面向きが登録された椅子等を向ける同じ単位内の単体member.id。不要なら空文字'},
        coverage,
      },required:['id','name','model_key','position','yaw','support_member','facing_member','coverage']}},
    },required:['id','label','purpose','min_assemblies','spacing_layer','max_gap','target_span','placement_region','placements','members']}},
  },required:['overall_intent','spatial_plan','capacity_plan','ground_surface','ground_color','tradeoffs','anchor_updates','units']};
}

export function compositionUnitRepairSchema(modelKeys,requiredAnchorIds=[]){
  const full=compositionUnitSchema(modelKeys,requiredAnchorIds);
  return {type:'object',properties:{spatial_plan:string,ground_surface:full.properties.ground_surface,ground_color:full.properties.ground_color,tradeoffs:{type:'array',items:string},anchor_updates:full.properties.anchor_updates,
    unit_updates:{...full.properties.units,description:'問題があるunitsだけ、元と同じidの完全な単位を出し直す。変更不要のunitsは省略。全景や全objectsを再生成しない'}},required:['spatial_plan','tradeoffs','anchor_updates','unit_updates']};
}

export function compositionDetailSchema(modelKeys,program,requiredAnchorIds=[]){
 const schema=compositionUnitSchema(modelKeys,requiredAnchorIds),unit=schema.properties.units.items;
 for(const field of ['placements','placement_region','min_assemblies'])delete unit.properties[field];
 unit.required=unit.required.filter(k=>!['placements','placement_region','min_assemblies'].includes(k));
 unit.properties.id.enum=program.regions.filter(r=>r.usage!=='open').map(r=>r.id);
 unit.properties.members.items.properties.coverage.properties.mode.enum=['single'];
 return schema;
}

export function compositionAnchorSchema(requiredAnchorIds=[]){
  return {type:'object',properties:{anchor_updates:compositionUnitSchema(['prop/3'],requiredAnchorIds).properties.anchor_updates},required:['anchor_updates']};
}

// Unit and member ids are internal labels (they become part of object ids), so an id the model wrote with a stray character
// ("grape_棚_unit") is cleaned to [A-Za-z0-9_] rather than failing the whole generation; a repeat gets a numeric suffix, and the
// support_member / facing_member that named the old id follow it. The plan is returned as a copy; ids that are already fine are untouched.
const SAFE_ID=/^[a-zA-Z0-9_]{1,64}$/,RESERVED_IDS=new Set(['__proto__','constructor','prototype']);
const cleanId=(id,fallback)=>{
  const base=String(id??'').normalize('NFKC').replace(/[^a-zA-Z0-9_]+/g,'_').replace(/_+/g,'_').replace(/^_+|_+$/g,'').slice(0,56)||fallback;
  return RESERVED_IDS.has(base)?`${base}_x`:base;
};
function uniqueIds(items,fallback){
  const taken=new Set(items.filter(item=>SAFE_ID.test(item?.id)&&!RESERVED_IDS.has(item.id)).map(item=>item.id)),seen=new Set(),renames=new Map();
  for(const item of items){
    if(!item||typeof item!=='object')continue;
    const original=item.id;
    if(SAFE_ID.test(original)&&!RESERVED_IDS.has(original)&&!seen.has(original)){seen.add(original);continue;}
    let next=cleanId(original,fallback),n=1;
    while(seen.has(next)||taken.has(next)&&next!==original)next=`${cleanId(original,fallback)}_${++n}`;
    seen.add(next);taken.add(next);item.id=next;
    if(typeof original==='string'&&!renames.has(original))renames.set(original,next);
  }
  return renames;
}
export function sanitizeCompositionUnitIds(plan){
  if(!plan||!Array.isArray(plan.units))return {plan,changes:[]};
  const copy=structuredClone(plan),changes=[];
  const unitRenames=uniqueIds(copy.units,'unit');
  for(const [from,to] of unitRenames)changes.push({kind:'unitIdCleaned',before:from,after:to});
  for(const unit of copy.units){
    if(!unit||!Array.isArray(unit.members))continue;
    const memberRenames=uniqueIds(unit.members,'member');
    for(const m of unit.members){for(const key of ['support_member','facing_member'])if(memberRenames.has(m?.[key]))m[key]=memberRenames.get(m[key]);}
    for(const [from,to] of memberRenames)changes.push({kind:'memberIdCleaned',unitId:unit.id,before:from,after:to});
  }
  return {plan:changes.length?copy:plan,changes};
}
export function mergeCompositionUnitRepair(previous,patch){
  if(!patch||!Array.isArray(patch.anchor_updates)||patch.unit_updates!==undefined&&!Array.isArray(patch.unit_updates))throw Error('修正はanchor_updatesとunit_updatesの配列にしてください。');
  const updates=new Map();
  for(const unit of patch.unit_updates||[]){
    if(!previous.units.some(u=>u.id===unit?.id)||updates.has(unit.id))throw Error('修正するunitsは元と同じ一意なidを保持してください。');
    const original=previous.units.find(u=>u.id===unit.id);
    updates.set(unit.id,{...unit,label:original.label,spacing_layer:original.spacing_layer,max_gap:original.max_gap,target_span:[...original.target_span],...(original.min_assemblies!==undefined?{min_assemblies:original.min_assemblies}:{}),...(original.placement_region?{placement_region:structuredClone(original.placement_region)}:{}),...(previous.space_program?{placements:structuredClone(original.placements)}:{})});
  }
  const anchors=new Map((previous.anchor_updates||[]).map(a=>[a.id,a]));
  const anchorIds=new Set();for(const a of patch.anchor_updates){if(!a?.id||anchorIds.has(a.id))throw Error('修正する構造物のIDが重複または欠落しています。');anchorIds.add(a.id);anchors.set(a.id,a);}
  return {...previous,...(typeof patch.spatial_plan==='string'?{spatial_plan:patch.spatial_plan}:{}),...(typeof patch.ground_surface==='string'&&patch.ground_surface!=='preserve'?{ground_surface:patch.ground_surface}:{}),...(typeof patch.ground_color==='string'&&patch.ground_color!=='preserve'?{ground_color:patch.ground_color}:{}),...(Array.isArray(patch.tradeoffs)?{tradeoffs:patch.tradeoffs}:{}),
    anchor_updates:[...anchors.values()],units:previous.units.map(u=>updates.get(u.id)||u)};
}

export function canPlanCompositionUnits(stage,{hasImage=false}={}){
  if(hasImage||!Array.isArray(stage?.objects)||!stage.objects.some(isCompositionUnitNative)||!stage.objects.some(o=>o.role==='ground')||
    stage.terrainDesign?.enabled||stage.objects.some(o=>o.role==='landform'||o.role==='water'&&o.riverProfile))return false;
  const replaced=new Set(stage.objects.filter(isCompositionUnitNative).map(o=>o.id));
  return !stage.objects.filter(o=>!isCompositionUnitNative(o)).some(o=>[o.supportId,o.attachment?.targetId,o.facingTargetId].some(id=>replaced.has(id)));
}

export function compositionUnitPlanContext({request,theme='',brief={},stage,feelings=[]}){
  // spatialStrategy is the coarse designer's proposal, not a user constraint.
  // Carrying it as a verified condition locks every refinement to that layout.
  const verifiedBrief=Object.fromEntries(Object.entries(brief).filter(([key])=>key!=='spatialStrategy'));
  const context=selectModelContext(request,{theme,roles:COMPOSITION_UNIT_ROLES,maxModels:24,feelings});
  const keys=new Set(context.models.map(m=>m.key));
  for(const object of stage.objects.filter(isCompositionUnitNative))keys.add(`${object.role}/${object.variant||1}`);
  const modelKeys=[...keys].filter(key=>{const [role,v]=key.split('/');return COMPOSITION_UNIT_ROLES.includes(role)&&getModelDefault(role,+v);});
  const anchors=stage.objects.filter(o=>!isCompositionUnitNative(o)).map(({id,name,role,type,pos,size,rot,points,surface,variant,placements})=>({id,name,role,type,pos,size,rot,points,surface,variant,placements}));
  // Extra positions on a fixed-size catalogue model that is not a unit's own kind (a fence part, a tower) are expanded after the units; asking for a path or wall redraw of it is unanswerable.
  const expandable=new Set(stage.objects.filter(canRepeatNativeModel).map(o=>o.id));
  const requiredAnchorIds=anchors.filter(o=>o.role!=='ground'&&Array.isArray(o.placements)&&o.placements.length&&!expandable.has(o.id)).map(o=>o.id);
  const catalogue=modelKeys.map(key=>{
    const [role,variant]=key.split('/'),model=getModelDefault(role,+variant),info=getModelInfo(role,+variant),orientation=getNativeModelOrientation(role,+variant);
    return JSON.stringify({model_key:key,label:info?.label,size:model.size,appearance:info?.description,pack:info?.pack,embeddedTextures:info?.imagesEmbedded||0,note:model.note,
      ...(orientation?{front:'ローカル+Z',facing_member:true}:{}),...(isNativeModelSupport({role,variant:+variant})?{support_member_target:true,support_height_m:+(model.size[1]*modelSupportFraction({role,variant:+variant})).toFixed(3),support_triangles_local_xz_m:info.supportTriangles.map(t=>t.map(([x,z])=>[+(x*model.size[0]).toFixed(3),+(z*model.size[2]).toFixed(3)]))}:{}),});
  }).join('\n');
  return {modelKeys,requiredAnchorIds,prompt:`あなたは3D空間の構成を設計する。個別の世界座標を列挙する前に、人が使う「場所」と、その同じ場所で関係を持つ実物をローカルな単位として設計する。JSONのみ。
【元の要求】${request}
【テーマ】${theme}
【検証済み条件】${JSON.stringify(verifiedBrief)}
【保持する実際の床・壁・道・建物等】${JSON.stringify(anchors)}
${requiredAnchorIds.length?`【必須の構造修正】${requiredAnchorIds.join(', ')}は基本形状に実GLB専用のplacementsを書いており、このままでは生成できない。anchor_updatesに各IDの完成した実形状を必ず出す。道なら曲がり方はpointsで作る。空配列で保持したり、unitsだけ直して済ませない。`:''}
地面・建物・カスタム形状は保持する。初期案の道や壁が不正・欠落の場合だけanchor_updatesへ実形状を出し直せる。曲がる散策路の要求ならrole=path/type=splineで3点以上の一直線でないpointsを具体化する。道の追加位置をplacementsで表現せず、実際の道の形をpointsにする。それ以外の初期案の家具・植物・設備は今回のunitsで設計し直す。【保持する実際の床・壁・道・建物等】に載っている柵・ゲート・遮蔽物・ランドマーク・塔・崖・建物などは既にあるので、regionsにもunitsにも入れ直さない。model_keyの一覧に無い物（工事用の柵など）の代わりに、別のモデルを同じ名前で置かない。今回のユーザーの明示の個数・寸法・余白・禁止を最優先に守る。候補にあるからという理由で追加しない。特定の既定配置・街・庭園・3箇所等へ固定しない。
【今回使える実モデルと実寸】
${catalogue}
葉・樹皮・花弁のテクスチャを求められている場合はembeddedTextures>0のモデルを優先し、画像のない単色の葉の塊をその代用として説明しない。ユーザーが特定のモデル名・番号を指定した場合はその指定を守る。
ground_surfaceは用途から選ぶ。ground_color=naturalなら選んだ材質本来の色になる。木の床は茶色の木目、草地grassと土soilは既存の画像の色を使う。白い木の床などの塗装を意図する場合だけground_colorへHEXを選ぶ。庭の散策路だけを石舗装するなら、地面全体をpavingにせず道だけに指定する。地面の寸法・位置は変わらない。同じ景観の植生はpackとembeddedTexturesを読んで質感を揃え、写真の葉と単色の樹冠を理由なく混在させない。
【場所を先に設計する】
- まず用途の場所と歩く帯を床の実寸に合わせて決め、unitsのplacementsにその場所の床高と向きを置く。原点と各memberのローカル座標を分ける。単位全体の中心が床内でも、端の実モデルがはみ出す配置は不可。
- 制作・作業の単位なら、机、椅子、実際の机上の機器や資料を一つのmembersへまとめる。椅子を引く側と座る向き、機器が載る天板の範囲を実寸で合わせる。別の作業場所へ同じ単位を使うならplacementsで場所と向きを変える。指定が「壁際へ一列だけにしない」なら、その列のまま終えず中央の作業場所・対面・向きの変わる場所等を用途から選ぶ。収納や会話の場所も人の使い方へつなぐ。
- capacity_planでは、床面積→入口/通路/休憩/収納などへ割り当てる実寸の範囲→主用途に残る範囲→実寸の一組と周囲の余白→その範囲で使える設備規模、の順に検討する。人数未指定なら自分が選んだ規模と明記し、ユーザーの必須人数にしない。「3エリア」等の領域数と机・席などの実数は別である。広い共同制作室を小さい家具数個の壁際配置だけで終えず、中央も使う作業領域を用途から割り当てる。
- 用途別に今回必要な完成した組数を先に選び、各unit.min_assembliesへ記録する。capacity_planはこの実数と使う範囲の理由を説明し、配置のない利用人数を主張しない。たとえば主用途を複数組にすると判断したのに、1組分のmembersと1配置だけで終えない。アプリが実際の展開組数を数え、計画数未満なら修正を要求する。組数を減らして通すことはできない。明示された個数や余白の指定は最優先する。
- 同じ作業席等を反復する場所はplacement_region.mode=fit_unitsでその用途に使う幅・奥行を割り当て、placementsは範囲の中心と向きにする。membersは机・椅子・機器の一組だけ（各coverage=single）。アプリが一組全体の実寸から範囲内に収まる組数を計算する。gap_width/gap_depthは組全体の外縁間の通路幅であり机の中心間隔ではない。入口・休憩・収納の領域と重ねない。単発の場所、明示の個数や余白指定はmanualで一つずつ配置する。花壇はunitのplacement_region=manualとmemberのcoverage=areaを使い、既に面を覆う花壇全体をfit_unitsで二重に反復しない。manualの幅・奥行・gapは0、stagger=false。全景を同じユニットで埋める必要はない。
- 高さと奥行きのある植栽を要求されたら、同じunits内に花・低木・下草等の必要な層をmembersとして重ね合わせる。花だけの角、低木だけの反対の角、草だけの別の角に分けて重層的な帯と説明しない。主役の周囲と外周の必要な部分を包む帯の幅・奥行を先に設計する。1株ずつの点在で代用しない。
- 同じ植物の帯はcoverage.mode=areaとし、その種類の実物で覆う幅・奥行と縁間の隙間を指定する。アプリが元の実寸から必要な行列数を計算するので、株数や追加全座標は書かない。帯の長さと厚みを必要な範囲まで具体化する。細い数株の小さな塊を大きい床へ離して置くだけで終えない。単体設備・家具・明示の個数・疎らな展示はsingleを使う。全景を同一の配列で埋めない。
- 散策路のpointsは世界座標の実物。道幅も読み、各帯の根元を道の外へ置く。「歩く帯を空ける」指定がある場合、areaの植栽可能な範囲から実際の曲線の道が差し引かれ、その上に根元が来る株は展開されない。singleの明示の実物は除去されず検査される。足元の道、見通しの抜け、入口、扉前、机の椅子側を空ける。植栽の層は帯の中で交じってよいが、家具や通路を花で埋めない。
- 樹木と植物のcoverage=areaは実際の地面の内側に根元がある範囲で展開され、指定があれば曲線/箱形の歩道も差し引く。樹冠は地面端や道へ張り出してよい。singleの明示した実物・個数は削除しない。樹木の冠の外形を読むとareaで大きな間隔や複数本になるため、休憩場所の一本の木にはsingleを使う。
- spacing_layer/max_gap/target_spanはユーザーの必須寸法ではなく、自分が設計する実物の計画。単位の実物だけの範囲を考え、床・樹冠・椅子を引く余白で水増ししない。離した用途・単体はnone/[0,0]とする。後で目標を小さくして合格にすることはできない。
【出力と座標】
units.idとmember.idは英数字/アンダースコアだけ。同じ単位内のsupport_memberとfacing_memberは実在するsingle member.idまたは空文字。床置きはsupport_member=""。机上は机idと実天板内のX/Z。member.positionのYは下面の高さで、単位の床高からの相対値。同じ天板の物同士や椅子と机は、実寸の外形が重なるだけでなく実モデルの表面が交差しない位置にする（モニターの脚と本、コーナーデスクの内側と椅子）。生成時の自動補正は50cm以内の最後の保険で、重なる計画のまま頼らない。coverage=singleではwidth/depth/gap_width/gap_depthを0、stagger=false。areaのgapは0以上、幅と奥行は正。実物の拡大や名前だけで形・数量を代用しない。overall_intent、spatial_plan、tradeoffs、label、purpose、nameは日本語。`};
}
