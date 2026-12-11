import { planAssembled } from './plans/assembled.js';
import { VARIETY_SHAPES } from './varietyShapes.js';

// Types combine a structural recipe with a set of named places. They use the
// same builders and checks as chapters 44–46, rather than duplicating geometry.
export function addVarietyLayouts(layouts) {
  const free = [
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
    layouts[mode][id] = { name, words, shape, roles, variety: true, plan: (stage, options) => planAssembled(stage, { ...options, mode,
      skeleton: { shape, areas: roles.map(role => ({ role, size:'medium', height:'level', at:'any' })), source:'type', from:id } }) };
  }
  // Type-preserving presses retain their own structural family and places.
  return { free, fps };
}
export const varietyShapeWords = () => Object.fromEntries(Object.entries(VARIETY_SHAPES).map(([id, d]) => [id, d.words]));
