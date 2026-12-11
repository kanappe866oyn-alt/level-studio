import { conceptsInText, conceptById } from './sensibility.js';
import { selectModelContext } from './modelSelectionContext.js';
import { PLACE_DESIGN_PRINCIPLES } from './placeDesignPrinciples.js';

// Spend one bounded design pass only for a positively requested developed
// composition. Ordinary or intentionally sparse requests keep the short path.
export function compositionDevelopmentRequested(request) {
  return String(request || '').normalize('NFKC').split(/[。！？!?\n]/).some(clause =>
    (/作り込(?:む|んだ|んで|みたい)|作り込み(?:のある|を加|がある)|生活感(?:のある|を出|がある)|豊か(?:な|に)|細部まで|奥行きのある植栽/.test(clause) || /(?:スカスカ|すかすか|がらんと|がらんどう|ガラガラ|殺風景)[^、,。]{0,8}?(?:したくない|にしない|にはしない|は嫌|はいや|避け|ならない)/.test(clause)) &&
    !/(?:生活感|豊かさ|作り込み|細部)(?:は|が|を)?(?:不要|なし|出さない|加えない)|作り込ま(?:ない|ず)|細部まで[^、,]*必要ない/.test(clause));
}

// An initial design that leaves a large floor nearly empty is developed too, unless the request itself limits what is placed.
// Density is the number of content objects (furniture, plants, trees, rocks, vehicles, buildings, landmarks) per 100 m2 of the largest floor.
const CONTENT_ROLES=new Set(['prop','plant','tree','rock','vehicle','building','landmark']);
const LIMITING=/だけ|のみ|限定|以外(?:は)?(?:置かない|不要|なし|無し)|少な(?:め|く|い)|まばら|疎(?:ら|に)|ミニマル|シンプル|最小限|必要最小|余白(?:を|が)?(?:広|多|大き|たっぷり|残)|広々|がらん|殺風景|何もない|空っぽ|ひとつ|一つ/;
// Named quantities and hand-built parts are what the request asked for; they are never padded.
const EXPLICIT_COUNT=/各\s*\d|(?:\d+|[一二三四五六七八九十]+)\s*(?:個|本|台|棟|軒|基|つ|か所|カ所|箇所|脚|枚|点|体|隻|艘|席|区画)|(?:部材|基本形状|プリミティブ|自作|押出し)|(?<![\p{Script=Han}\p{Script=Katakana}ー])(?:箱から|箱を|円柱を)/u;
export const SPARSE_DENSITY_PER_100M2=1.5,SPARSE_MIN_FLOOR_M2=150,SPARSE_MAX_CONTENT=60;
export function initialStageDensity(stage){
  const objects=Array.isArray(stage?.objects)?stage.objects.filter(o=>o&&typeof o==='object'):[];
  const floors=objects.filter(o=>o.role==='ground'&&Array.isArray(o.size)).map(o=>o.size[0]*o.size[2]).filter(Number.isFinite);
  if(!floors.length)return null;
  const area=Math.max(...floors);
  const content=objects.filter(o=>CONTENT_ROLES.has(o.role)).reduce((sum,o)=>{
    const grid=o.placement_grid,many=grid?.rows*grid?.columns;
    return sum+(Number.isInteger(many)&&many>1?many:Array.isArray(o.placements)&&o.placements.length?o.placements.length+1:1);
  },0);
  return {area,content,per100:area>0?content/area*100:0};
}
export function sparseInitialDesign(stage,request){
  const text=String(request||'').normalize('NFKC');
  // Without the request text there is nothing to tell a deliberately sparse scene from an unfinished one.
  if(!text.trim())return false;
  const density=initialStageDensity(stage);
  if(!density||density.area<SPARSE_MIN_FLOOR_M2||density.content>=SPARSE_MAX_CONTENT||density.per100>=SPARSE_DENSITY_PER_100M2)return false;
  return !LIMITING.test(text)&&!EXPLICIT_COUNT.test(text)&&!/[XYZ]\s*[:=]|座標|位置を固定|配置を固定/i.test(text);
}

export function compositionDevelopmentPrompt(contract, stage) {
  const objects=Array.isArray(stage?.objects)?stage.objects.filter(o=>o&&typeof o==='object'):[];
  const initial = { ground: objects.filter(o => o.role === 'ground').map(o => ({ size:o.size, pos:o.pos })),
    proposedModels:[...new Set(objects.map(o=>`${o.role}/${o.variant||1}`))],
    intent:stage?.design_rationale?.overall_intent };
  return `${contract}
【初期案から用途と景観を具体化する】
下記は要求を整理した直後の初期案。元の要求と検証済み条件を読み直し、要求にある作り込み・生活感・豊かさ、または要求が名指しする場所の用途に足りる量と構成を満たす全stageを設計し直す。
0. 場面の計画（配置の前に決める）: (a)主役＝要求が示す場所の用途を最も表す物・設備・建物。(b)周辺に必要な物＝主役を使う・支える・補う物（例: 作業台なら道具・材料・収納・灯り）と、その場所の様式に合う背景。(c)歩く場所＝入口から主役と各用途へ続く、人が通れる幅の連続した通路。物や壁で塞がない。(d)残す余白＝主役の周りの作業余白・視線の抜け・何も置かない広がり。用途が複数あるなら用途ごとに別の場所を割り当て、離れた用途を一つの塊にしない。要求が少なさ・余白・特定の物を置かないことを求めるなら、その指定を最優先して増やさない。
各objectsは最初にrepeat_modeを決めてから座標を計算する。単体single、同じ実物が連続する小さな帯や複数列はgrid、不規則な追加位置はmanual。規則のある帯を単株の数点散布で済ませずgridを選び、幅・奥行に必要な実物量を行列と実寸で実現する。gridを選んだらplacement_gridはnullにできない。明示の少数・疎らさ・不規則な配置をgridへ強制しない。
1. 床の実寸と各モデルの実寸から、使う場所・歩く帯・境界・見通しの抜けを決める。列挙された物を各1個ずつ大きな床へ置いただけで終わらず、用途に必要な実物の量と配置を具体化する。明示の個数・禁止・疎らさ・寸法は厳守する。
2. 主役の周囲に何があれば用途や暮らしが読めるかを設計する。同じ物を増やすだけ、無関係な小物の均等散布、物を遠くへ離すだけで作り込みの代用にしない。一つの設備や家具群を使う足元・支持面・向きと、隣の用途へ歩く関係まで合わせる。
3. 連続した植栽帯を要求された場合は、小さな帯ごとのplacement_gridで必要な株数を具体化する。一覧の株幅・奥行と必要な帯の長さ・厚みから行列数と株間を計算する。長さは(列数-1)×step_width+株幅、厚みは(行数-1)×step_depth+株奥行。各帯の内部の株間は一定でよい。帯の位置・向き・大きさと千鳥のずれを使い、異なる高さの層と歩く抜けを残す。規則のない境界の調整や点在する物はplacementsへ書く。単株数個を植栽帯と命名して済ませない。明示の少数・疎らさでは増やさずplacement_grid=null。家具群なら人のための作業余白と家具そのもののtarget_spanを混同しない。少数の物で実現できない範囲を根拠なく計画しない。
4. 今回の一覧の外観説明も読み、求める質感・輪郭・細部に合う実モデルを選ぶ。元の材質と実寸を保つ。特定テーマの完成配置を流用しない。構造・道・植栽・設備の役割が互いに分かるようにし、ユーザーが要らない物は追加しない。
5. composition_groupsは実際に近接して使う一つの場所ごとに分ける。歩く帯を挟む別々の花壇や、離して使う別の作業席・設備を一つの連続した塊として計画しない。同じ種類というだけで全物体を一群にしない。植栽帯では各帯の長さと複数列の厚みを、机なら一席の机・椅子・机上物を、用途と実寸から具体化してからその群のtarget_spanを計算する。target_spanは道や作業余白を含む場所の寸法ではなく実物だけの幅・奥行。離した配置や単体の群はspacing_layer=none/target_span=[0,0]で正直に表し、連続する植物の帯や近接する設備の群には実物の計算に合うmax_gapを記す。歩く余白をつなぎの物で埋めない。
最初の設計段階なので、元の要求を守りながら初期案の構成・数量・AI自身のtarget_span/max_gapを実現可能な計画へ整えられる。この出力の後は計画を固定して実配置を照合する。必須条件は弱めない。説明だけを言い換えずobjectsの座標・モデル・必要な追加位置を具体化する。JSONにはobjects/ground_fit/atmosphere/terrainDesign/design_rationaleを通常のスキーマどおり含める。
${PLACE_DESIGN_PRINCIPLES}
初期案の土台とモデル候補（配置・数量・グループの計画をそのまま複写せず、上の要求から具体化する）:
${JSON.stringify(initial)}`;
}

// A request that names a place by its use (a workshop, a kitchen, a market, a school) and gets back a handful of objects has not been
// given that place yet. Floors and markers do not make a place; the things in it do. How many things a use needs grows with the floor
// (the side length, not the area: a bigger room does not need proportionally more), and a request that limits what is placed, counts it,
// fixes positions or lists five or more named things is never padded.
const SUBSTANCE_ROLES=new Set([...CONTENT_ROLES,'wall','cover','barrier','tower','cliff']);
const LISTS_MANY=/[、，,・][^。]*[、，,・][^。]*[、，,・][^。]*[、，,・]/;
export function stageSubstance(stage){
  const objects=Array.isArray(stage?.objects)?stage.objects.filter(o=>o&&typeof o==='object'):[];
  const floors=objects.filter(o=>o.role==='ground'&&Array.isArray(o.size)).map(o=>o.size[0]*o.size[2]).filter(Number.isFinite);
  const area=floors.length?Math.max(...floors):0;
  const count=objects.filter(o=>SUBSTANCE_ROLES.has(o.role)).reduce((sum,o)=>{const many=o.placement_grid?.rows*o.placement_grid?.columns;return sum+(Number.isInteger(many)&&many>1?many:Array.isArray(o.placements)&&o.placements.length?o.placements.length+1:1);},0);
  return {area,count};
}
// The dictionary knows some places by name; any other place is named by what it ends in (古本屋, 診療所, 美術館, 駅前の広場, 稽古場).
// Words that only say "somewhere" or name a thing to stand on are not places.
const PLACE_NOUN=/[\p{Script=Han}\p{Script=Katakana}ー]{1,8}(?:屋|店|場|所|室|館|園|院|港|駅|工房|教室|市場|広場|通り|道場|牧場|農場|劇場|神社|寺|城|砦|基地)/gu;
const NOT_A_PLACE=/^(?:場所|居場所|隠れ場所|足場|立場|持ち場|会場|現場|出場|登場|部屋|屋根|屋上|所々|各所|数か所|何か所|近所|箇所|カ所|か所|どこか|ここ|そこ)$/u;
export function namedUses(request){
  const text=String(request||'').normalize('NFKC');
  const fromDictionary=[...conceptsInText(text).invoked].filter(([id,weight])=>weight>=1&&conceptById(id)?.axis==='setting').map(([id])=>conceptById(id).label);
  const nouns=[...text.matchAll(PLACE_NOUN)].map(m=>m[0]).filter(word=>!NOT_A_PLACE.test(word)&&!/^[\p{Script=Han}]?[場所]$/u.test(word)&&!/(?:屋根|屋上|足場|場所|立場|居場|近所|箇所|各所)$/u.test(word));
  return [...new Set([...fromDictionary,...nouns])];
}
const limitsPlacement=text=>LIMITING.test(text)||EXPLICIT_COUNT.test(text)||/[XYZ]\s*[:=]|座標|位置を固定|配置を固定/i.test(text);
export const expectedSubstance=area=>Math.max(6,Math.ceil(Math.sqrt(area)*.6));
export function underbuiltForUse(stage,request){
  const text=String(request||'').normalize('NFKC');
  if(!text.trim()||limitsPlacement(text)||LISTS_MANY.test(text))return null;
  const uses=namedUses(text);
  if(!uses.length)return null;
  const {area,count}=stageSubstance(stage);
  if(area<30)return null;
  const need=expectedSubstance(area);
  if(count>=need)return null;
  // Things the request names outright are the content it asked for: a stage that holds no more than that was not left thin, it was written out.
  const named=new Set(selectModelContext(text,{theme:''}).models.filter(m=>m.reason==='explicit'||m.reason==='requested-family').map(m=>m.family)).size;
  return count>named?{uses,count,need,area,named}:null;
}
// What the finished stage shows against what its request named, recorded with the stage. "thin" is said plainly; nothing is claimed about looks.
export function describeStageDensity(objects,request){
  const text=String(request||'').normalize('NFKC'),{area,count}=stageSubstance({objects}),uses=namedUses(text),limited=limitsPlacement(text)||LISTS_MANY.test(text);
  const expected=uses.length&&!limited&&area>=30?expectedSubstance(area):null;
  return {floorArea:Math.round(area),objects:count,per100m2:area>0?+(count/area*100).toFixed(2):0,namedUses:uses,expectedAtLeast:expected,verdict:limited?'limited-by-request':!uses.length?'no-named-use':expected===null?'floor-too-small-to-judge':count>=expected?'adequate':'thin'};
}
