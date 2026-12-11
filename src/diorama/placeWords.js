// (2026-11-22, docs chapter 46) Place words: the places a request names (港・倉庫・駅・市場・学校・墓地…), what on a
// built stage shows that place (its marks, tags of src/diorama/tags.js), and which parts an assembled skeleton dresses
// itself with for it (stage 1). A world (themes.js) decides the colours and the group of parts (assembledDress.js); a
// place word adds or swaps parts inside that world. Words only choose parts that exist; never coordinates.
//
//   words  the request's words for the place
//   marks  tags any one of which shows the place on a built stage (the yardstick, tools/diorama_place_eval.mjs)
//   fills  blockFill kinds an assembled FPS field fills between its lanes with (assembledDress.js)
//   cover  laneCover kinds for its open squares
//   props  squareProp kinds for the squares' corners
//   edge   how the assembled field's rim reads for this place (a quay, a fence...), see assembledDress.js EDGES
//   course props an assembled course puts on its plateaus (assembledCourse.js dressCourse)
//   sections the course sections a place prefers (a factory's belts, gears and pistons), see assembledCourse.js
export const PLACES = {
  harbor: { name: '港', words: /港|波止場|埠頭|岸壁|桟橋|漁村|漁港|船着き場/, marks: ['harbor', 'pier', 'crane', 'container', 'boat'], fills: ['containers', 'warehouse', 'quayCrane', 'containers'], cover: ['container', 'crates', 'barrels'], props: ['bollard', 'crates'], edge: 'quay', course: ['bollard', 'crates', 'container'] },
  warehouse: { name: '倉庫', words: /倉庫|コンテナ/, marks: ['warehouse', 'container'], fills: ['warehouse', 'containers', 'warehouse'], cover: ['container', 'crates', 'pallets'], props: ['crates'], course: ['crates', 'container'] },
  station: { name: '駅', words: /駅|線路|電車|鉄道|車両基地|鉄橋/, marks: ['station', 'train', 'rail'], fills: ['railYard', 'platform', 'railYard'], cover: ['crates', 'lowWall'], props: ['lamp'], course: ['rail'] },
  market: { name: '市場', words: /市場|屋台|露店|商店街|バザール|マーケット|夜市|夜店|縁日/, marks: ['market', 'shop'], fills: ['market', 'market', 'houses'], cover: ['stall', 'cart', 'crates'], props: ['stall'], course: ['stall'] },
  school: { name: '学校', words: /学校|校舎|校庭|教室/, marks: ['school', 'classroom', 'blackboard', 'desk'], fills: ['schoolBlock', 'block'], cover: ['lowWall', 'planters'], props: ['planter'], course: [] },
  factory: { name: '工場', words: /工場|工房|製鉄所|プラント/, marks: ['warehouse', 'container', 'conveyor', 'gear', 'forge', 'turbine', 'reactor', 'crane'], fills: ['tanks', 'pipes', 'warehouse'], cover: ['barrels', 'crates'], props: ['crates'], course: ['crates', 'barrels'], sections: ['conveyor', 'gears', 'pistons'] },
  graveyard: { name: '墓地', words: /墓地|墓石|お墓/, marks: ['grave'], fills: ['graves'], cover: ['tomb', 'brokenWall'], props: [], course: ['grave'] },
  temple: { name: '寺', words: /お寺|寺院|山寺|本堂|境内|参道/, marks: ['temple', 'pagoda', 'bell_tower', 'stone_lantern', 'torii'], fills: [], cover: [], props: ['stoneLantern'], course: ['stoneLantern'] },
  shrine: { name: '神社', words: /神社|鳥居/, marks: ['shrine', 'torii', 'stone_lantern', 'lantern'], fills: [], cover: [], props: ['stoneLantern'], course: ['stoneLantern'] },
  lantern: { name: '提灯・灯籠', words: /提灯|灯籠/, marks: ['lantern', 'stone_lantern'], fills: [], cover: [], props: ['lantern'], course: ['lantern'] },
  castle: { name: '城', words: /お城|城壁|天守|跳ね橋|(?<!下)城(?!下)/, marks: ['keep', 'city_wall', 'gate', 'moat', 'drawbridge', 'throne_room'], fills: [], cover: [], props: [], course: [] },
  fountain: { name: '噴水', words: /噴水/, marks: ['fountain'], fills: [], cover: [], props: ['fountain'], course: ['fountain'] },
  lighthouse: { name: '灯台', words: /灯台/, marks: ['lighthouse'], fills: [], cover: [], props: [], course: [] },
  campsite: { name: 'キャンプ場', words: /キャンプ場|テント|たき火/, marks: ['tent', 'campsite', 'campfire'], fills: [], cover: [], props: [], course: [] },
  zoo: { name: '動物園', words: /動物園/, marks: ['zoo', 'animal'], fills: [], cover: [], props: [], course: [] },
  construction: { name: '工事現場', words: /工事現場|工事の足場|鉄骨/, marks: ['construction', 'crane'], fills: ['site', 'site', 'pipes'], cover: ['pallets', 'barrels'], props: ['crates'], course: ['crates'] },
  ruins: { name: '遺跡', words: /遺跡|廃墟|神殿/, marks: ['ruins', 'pyramid'], fills: [], cover: [], props: [], course: [] },
  bamboo: { name: '竹林', words: /竹林/, marks: ['bamboo'], fills: [], cover: [], props: [], course: [] },
  farm: { name: '牧場・畑', words: /牧場|田んぼ|茶畑/, marks: ['farm', 'cow', 'field'], fills: [], cover: [], props: [], course: [] },
  onsen: { name: '温泉', words: /温泉/, marks: ['onsen', 'bathhouse', 'steam'], fills: [], cover: [], props: [], course: [] },
  alley: { name: '路地', words: /路地/, marks: ['alley'], fills: ['alleyHouses', 'alleyHouses', 'houses'], cover: ['crates', 'planters'], props: ['crates'], course: [] },
  amusement: { name: '遊園地', words: /遊園地/, marks: ['amusement_park', 'ferris_wheel', 'coaster', 'carousel'], fills: [], cover: [], props: [], course: [] },
  treasure: { name: '宝', words: /宝箱|宝の山|お宝/, marks: ['treasure'], fills: [], cover: [], props: [], course: [] },
  snowman: { name: '雪だるま', words: /雪だるま/, marks: ['snowman'], fills: [], cover: [], props: [], course: [] },
};

// the places a request's words name, in the order they appear (a place nested in another's word, 倉庫 in 倉庫街, is
// still its own place)
export function placesIn(text = '') {
  const t = String(text || '');
  const out = [];
  for (const [id, p] of Object.entries(PLACES)) { const m = t.match(p.words); if (m) out.push({ id, word: m[0], i: m.index }); }
  return out.sort((a, b) => a.i - b.i).map(({ id, word }) => ({ id, word }));
}

// the places named by an area's role (港・倉庫・市場… from the skeleton's areas, the type's roles)
export function placesOfRoles(roles = []) {
  const out = new Set();
  for (const r of roles) for (const { id } of placesIn(r)) out.add(id);
  return [...out];
}

// does a stage show the place (any of its marks among the given tags)?
export const placeShown = (id, tags) => (PLACES[id]?.marks || []).some(m => tags.has(m));

// a place's own centre piece for an assembled skeleton (landmark kinds of kit.js), used when the request asks for none
export const PLACE_LANDMARKS = { harbor: 'lighthouse', station: 'station', school: 'school' };
