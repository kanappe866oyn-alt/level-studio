import { planAssembled } from './plans/assembled.js';
import { VARIETY_SHAPES } from './varietyShapes.js';
import { OUTDOOR_TYPES } from './outdoorCatalog.js';
import {outdoorOrder,addOutdoorOrder} from './outdoorOrder.js';

// Types combine a structural recipe with a set of named places. They use the
// same builders and checks as chapters 44–46, rather than duplicating geometry.
export function addVarietyLayouts(layouts) {
  const free = [
    ['bamboo_paths','竹林の集落の曲がり道','pinwheel',['竹林','村','庭園'],['竹林の集落','竹林の小道']],
    ['cloister_courts','修道院の連なる中庭','courtyardChain',['回廊','中庭','庭園'],['修道院','連なる中庭']],
    ['greenhouse_walk','温室庭園の内庭巡り','inward',['庭園','花の広場','回廊'],['温室庭園','内庭へ']],
    ['salt_quays','岸辺の交易所と分岐路','delta',['港','市場','広場'],['塩湖','塩湖の','河口の道','干潟','水上集落']],
    ['mining_terraces','鉱山集落の段丘','escarpment',['岩場','市場','村'],['鉱山集落','段丘の道']],
    ['station_lanes','駅前広場と並列の細道','switchyard',['駅','商店街','公園'],['駅前の通り','駅前広場']],
    ['western_yards','西部の通りと裏庭','courtyardChain',['宿場町','市場','広場'],['西部開拓','西部の町']],
    ['lavender_fields','ラベンダー畑の段々道','escarpment',['畑','庭園','村'],['ラベンダー畑','段々畑']],
    ['mushroom_trails','キノコの森の曲がり道','pinwheel',['森','木立','広場'],['キノコの森','きのこの森']],
    ['market_spurs','くし形の市場と路地','comb',['市場','路地','商店街'],['くし形の市場','くし形の通り']],
    ['garden_loops','二連の庭園広場','doubleRing',['庭園','花の広場','公園'],['二連の庭園','二つの輪の庭園']],
    ['ridge_walk','段違いの尾根の町','staircase',['坂の町','丘の上','見晴らしの広場'],['段違いの町','尾根の町','階段状の通り']],
    ['promenade','帯状の海辺の散歩道','ribbon',['海辺の広場','港','市場'],['帯状の散歩道','長く曲がる港']],
    ['timber_lanes','S字に曲がる家並み','S',['家並み','市場','路地'],['S字の家並み','S字の街']],
    ['grove_paths','枝道のある森の集落','branches',['森','木立','村'],['枝道の森','枝分かれした森']],
    ['fan_garden','扇形に広がる公園','fan',['公園','庭園','花の広場'],['扇形の公園','扇形の庭']],
    ['gallery_walk','段違いの遺跡の道','staircase',['遺跡','岩場','見張り台'],['段違いの遺跡','階段状の遺跡']],
    ['arcade_walk','並行する回廊の街','arcade',['回廊','広場','市場'],['並行する回廊','格子の回廊']],
    ['orchard_lanes','果樹園と畑の分かれ道','comb',['畑','果樹園','村'],['果樹園の小道','畑の分かれ道']],
  ];
  const fps = [
    ['shipyard_flanks','造船所の三つの埠頭','delta',['港','倉庫'],['造船所','河口の道']],
    ['mesa_front','赤い台地と谷の前線','escarpment',['岩場'],['赤い台地','台地の砦']],
    ['snow_market','雪祭りの市場と横道','switchyard',['市場'],['雪祭り','雪の市場']],
    ['bamboo_flanks','竹林の十字の前線','pinwheel',['森'],['竹林の基地','竹林の戦場']],
    ['western_courts','西部の中庭の攻防','courtyardChain',['路地','市場'],['西部開拓','西部の町']],
    ['salt_crossings','水路と渡り道の攻防','delta',['港'],['塩湖','デルタ状','干潟','水上集落']],
    ['cloister_field','修道院の回廊の攻防','courtyardChain',[],['修道院','連なる中庭']],
    ['mining_flanks','鉱山集落の高低の攻防','escarpment',['倉庫'],['鉱山集落','段丘状']],
    ['warehouse_spurs','くし形の倉庫街','comb',['倉庫','港'],['くし形の倉庫街']],
    ['twin_courts','二連の中庭の攻防','doubleRing',[],['二つの輪の基地','二連の中庭']],
    ['terraced_flanks','段違いの両側の通り','staircase',[],['階段状の通り','段違いの戦場']],
    ['switchback_front','S字の前線','S',[],['S字の前線','S字の対戦']],
    ['fan_outpost','扇形の基地','fan',[],['扇形の基地']],
    ['woodland_branches','枝道の森の戦場','branches',['森'],['枝道のある森','枝分かれした戦場']],
    ['offset_streets','帯状にずれた市街地','ribbon',['路地'],['帯状の市街地','長く曲がる市街地']],
    ['arcade_field','並行する回廊の戦場','arcade',[],['並行する回廊','格子の回廊']],
  ];
  for (const [mode, definitions] of [['free', free], ['fps', fps]]) for (const [id, name, shape, roles, words] of definitions) {
    layouts[mode][id] = { name, words, shape, roles, ...(shape === 'courtyardChain' ? { compatible: ['enclose'] } : {}), variety: true, plan: (stage, options) => planAssembled(stage, { ...options, mode,
      skeleton: { shape, areas: roles.map(role => ({ role, size:'medium', height:'level', at:'any' })), source:'type', from:id } }) };
  }
  // Type-preserving presses retain their own structural family and places.
  for(const mode of ['free','fps','athletic'])for(const t of OUTDOOR_TYPES.slice(0,mode==='free'?52:48)){
    layouts[mode][t.id]={name:`${t.name}${mode==='fps'?'の三方向の攻防':mode==='athletic'?'の連続コース':'の散策路'}`,words:t.words,shape:t.shape,roles:t.roles,
      variety:true,outdoor:true,askOnly:true,...(VARIETY_SHAPES[t.shape].fps.core==='islands'?{compatible:['islands']}:{}),...(mode==='athletic'?{noEscape:true}:{}),
      plan:(stage,options)=>{
        const ordered=mode!=='athletic'?outdoorOrder(options.text):null;
        const roles=ordered?[...ordered,...t.roles.filter(r=>!ordered.some(o=>o.includes(r)))].slice(0,6):t.roles;
        const r=stage.streamFor('外の区域の並び');
        const namedOutline=/形|状|三日月|魚骨|渦|くびれ|環礁/.test(t.name);
        const waterside=['meander','inletChain','headlands','necklace','oxbow','lagoonSteps','staggeredIsles','atollSpur'].includes(t.shape);
        const alternatives=waterside?['meander','inletChain','headlands','necklace','oxbow','lagoonSteps']:['ridgeFork','saddle','buttes','zigCourts','offsetCourts','spineTurn','chevron','longSwitch'];
        const pool=[t.shape,...alternatives].filter(s=>!(ordered&&mode==='fps'&&VARIETY_SHAPES[s].fps.core==='islands'));
        const shape=namedOutline&&pool.includes(t.shape)?t.shape:r.pick(pool);
        const count=mode==='fps'?null:r.int(Math.max(4,roles.length),Math.max(roles.length,Math.min(10,VARIETY_SHAPES[shape].path.length)));
        const plan=planAssembled(stage,{...options,mode,skeleton:{shape,...(count?{count}:{}),...(ordered?{orderedRoles:ordered}:{}),
        ...(t.count?{fpsProfile:{...VARIETY_SHAPES[t.shape].fps,K:VARIETY_SHAPES[t.shape].fps.core==='islands'?0:1,axis:6+(t.index%3)*2,D:40+(t.index%3)*4}}:{}),
        areas:roles.map(role=>({role,size:'medium',height:'level',at:'any'})),source:'type',from:t.id}});
        return addOutdoorOrder(stage,plan,ordered);
      }};
  }
  return { free, fps };
}
export const varietyShapeWords = () => Object.fromEntries(Object.entries(VARIETY_SHAPES).map(([id, d]) => [id, d.words]));
