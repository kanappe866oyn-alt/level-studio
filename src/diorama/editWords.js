// (2026-12-07, docs chapter 63) Reading one sentence that asks to change the selected place ("この建物を学校に",
// "ここに森を足して", "古くして"). The reading is words only: what to do (action), to what (unit), into what (value),
// how much / which way (amount, dir) and a look. Never a position or a size: where things go, how big they are and how
// they join stay with the code (regenerate.js). The same reading comes from the AI (EDIT_SCHEMA) or from the words here.
import { ROOM_KINDS } from './contents.js';
import { INDOOR_BUILDINGS, INDOOR_ROOMS, indoorBuildingKind, indoorRoomKind } from './indoorCatalog.js';
import { BUILDINGS } from './floorGraph.js';

export const EDIT_ACTIONS = ['kind', 'add', 'remove', 'thin', 'resize', 'floors', 'move', 'turn', 'look', 'unknown'];
export const EDIT_UNITS = ['auto', 'piece', 'building', 'room', 'area'];
export const EDIT_DIRS = ['back', 'front', 'left', 'right', 'path', 'start', 'turn'];
export const EDIT_LOOKS = ['brick', 'wood', 'stone', 'white', 'red', 'blue', 'yellow', 'green', 'black', 'pink', 'concrete', 'glass', 'night', 'sunset', 'morning', 'day', 'old', 'new'];

// ---- the vocabulary ----
// building kinds: the big buildings one walks into (floorGraph.js BUILDINGS) and the small ones a town house can become
export const BUILDING_KINDS = {
  ...Object.fromEntries(Object.values(INDOOR_BUILDINGS).map(b=>[b.id,{name:b.name,words:b.words,indoor:b.id}])),
  school: { name: '学校', words: ['学校', '校舎', '小学校', '中学校', '高校'], indoor: 'school' },
  hospital: { name: '病院', words: ['病院', '診療所', '医院', 'クリニック'], indoor: 'hospital' },
  library: { name: '図書館', words: ['図書館'], indoor: 'library' },
  museum: { name: '美術館', words: ['美術館', '博物館'], indoor: 'museum' },
  aquarium: { name: '水族館', words: ['水族館'], indoor: 'aquarium' },
  castle: { name: '城', words: ['お城', '城', '宮殿'], indoor: 'castle' },
  inn: { name: '宿', words: ['旅館', '宿屋', 'ホテル', '宿'], indoor: 'inn' },
  office: { name: 'オフィス', words: ['オフィス', '事務所', '会社', 'ビル'], indoor: 'office' },
  mansion: { name: '屋敷', words: ['お屋敷', '屋敷', '洋館', '邸宅'], indoor: 'house' },
  shop: { name: 'お店', words: ['お店', '商店', 'パン屋', 'カフェ', '喫茶店', '本屋', '花屋', '店'] },
  church: { name: '教会', words: ['教会', 'チャペル'] },
  warehouse: { name: '倉庫', words: ['倉庫', '物置小屋', '納屋'], indoor: 'facility' },
  tower: { name: '塔', words: ['見張り塔', '時計塔', '塔'] },
  house: { name: '家', words: ['民家', '住宅', 'おうち', '一軒家', '家'] },
};
// room kinds (contents.js ROOM_KINDS) and the names people use for them
const ROOM_ALIASES = { 職員室: 'office', 校長室: 'office', 社長室: 'office', 理科室: 'lab', 実験室: 'lab', 保健室: 'ward', キッチン: 'kitchen', 調理室: 'kitchen',
  風呂: 'bath', お風呂: 'bath', 浴場: 'bath', ギャラリー: 'gallery', 応接室: 'lounge', 待合室: 'lounge', リビング: 'lounge', 居間: 'lounge', 寝室: 'bedroom',
  ベッドルーム: 'bedroom', 子ども部屋: 'bedroom', 子供部屋: 'bedroom', 物置: 'storeroom', 書庫: 'archive', ボイラー室: 'machine_room', 診察室: 'ward', 病室: 'ward',
  音楽室: 'classroom', 美術室: 'gallery', 図工室: 'classroom', 食堂: 'dining', ダイニング: 'dining', 宴会場: 'dining', 牢屋: 'cell', 謁見の間: 'throne_room' };
export const ROOM_WORDS = (() => {
  const out = Object.entries(ROOM_ALIASES).filter(([w])=>!Object.values(INDOOR_ROOMS).some(r=>r.name===w)).map(([w, k]) => [w, k]);
  for (const [k, v] of Object.entries(ROOM_KINDS)) if (v.name) out.push([v.name, k]);
  return out.sort((a, b) => b[0].length - a[0].length);
})();
// what a place (an area) can become
export const AREA_KINDS = {
  forest: { name: '森', words: ['森', '林', '雑木林', '木立', '樹海'] },
  park: { name: '公園', words: ['公園', '遊び場'] },
  plaza: { name: '広場', words: ['広場', '石畳'] },
  flowers: { name: '花畑', words: ['お花畑', '花畑', '花壇', '庭園', '庭', 'ガーデン'] },
  field: { name: '畑', words: ['畑', '田んぼ', '菜園', '農園'] },
  pond: { name: '池', words: ['池', '泉'] },
  market: { name: '市場', words: ['市場', 'マーケット', '屋台村', '商店街'] },
  empty: { name: '空き地', words: ['空き地', '更地', '空地'] },
};
// what can be added (editing.js ADDABLE ids, and the made-up ones: a forest, a bridge, a floor, a pond)
export const ADD_WORDS = [
  ['forest', ['森', '林', '雑木林', '木立']], ['bridge', ['橋', '渡り廊下', 'つり橋', '吊り橋']], ['floor', ['階', 'フロア']], ['pond', ['池', '泉']],
  ['fountain3', ['噴水']], ['tree', ['木', '樹', '並木']], ['bench', ['ベンチ', '椅子', 'いす']], ['lamp', ['街灯', 'ライト', '灯り', '明かり', 'ランプ']],
  ['stall', ['屋台', '露店']], ['tall', ['ビル', '3階建ての建物', '高い建物']], ['house', ['家', '建物', '小屋', 'お店', '店']], ['tower', ['塔', '見張り台', '見張り塔']],
  ['rock', ['岩', '石']], ['planter', ['花壇', '花', 'プランター']], ['slide', ['すべり台', '滑り台']], ['swing', ['ブランコ']], ['jungle_gym', ['ジャングルジム']],
  ['bars', ['鉄棒']], ['car', ['車', '自動車']], ['treasure', ['宝箱', 'お宝']], ['torii', ['鳥居']], ['stone_lantern', ['灯籠', '灯篭']], ['grave', ['墓', 'お墓']],
  ['balloon', ['風船']], ['sandbags', ['土嚢']], ['corner', ['L字']], ['cover', ['壁', '遮蔽', '塀']], ['crates', ['木箱', '箱']], ['barrels', ['樽', 'ドラム缶']],
  ['stairs', ['階段']], ['deck', ['台', 'やぐら', '展望台']], ['spring', ['バネ', 'ジャンプ台']], ['gear', ['歯車']], ['plank', ['板', '一本橋']], ['steps', ['足場', '飛び石']],
  ['blink', ['開閉', '消える足場']],
];
const LOOK_WORDS = [
  ['brick', /レンガ|煉瓦|れんが/], ['wood', /木造|木の|木で|木製|丸太/], ['stone', /石造|石の|石で|石垣/], ['concrete', /コンクリ/], ['glass', /ガラス/],
  ['white', /白く|白い|白に|真っ白/], ['red', /赤く|赤い|赤に/], ['blue', /青く|青い|青に/], ['yellow', /黄色/], ['green', /緑に|緑色/], ['black', /黒く|黒い|黒に/],
  ['pink', /ピンク/], ['night', /夜/], ['sunset', /夕方|夕焼け|夕暮れ|黄昏/], ['morning', /朝/], ['day', /昼/],
  ['old', /古く|古び|ボロ|廃墟|さびれ|寂れ|朽ち|年季/], ['new', /新しく|新しい|きれいに|綺麗に|ピカピカ|新品/],
];
const KANJI_NUM = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 };
const num = s => (s == null ? null : KANJI_NUM[s] ?? Number(String(s).replace(/[０-９]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xfee0))));
// the longest listed word in the text ("木箱" before "木")
const findWord = (text, list) => { let best = null; for (const [id, ws] of list) for (const w of ws) { const i = text.indexOf(w); if (i >= 0 && (!best || w.length > best.word.length)) best = { id, word: w, at: i }; } return best; };
// the word just before 「に」 at the end of the asking part ("〜を学校に", "〜を図書室にして")
const intoPart = t => (t.match(/(?:を|は)?([^をはにへ、。]+?)に(?:して|変えて|変更|する|なる|建て替え|作り直し|作りかえ|作り替え|ください|$)/) || [])[1] || '';

// "この部屋" / "この建物" / "ここ・このエリア・まわり" / "この部品": the unit the words name (null: let the code decide)
export function unitWords(text = '') {
  if (/(この|その|あの)?部屋/.test(text)) return 'room';
  if (/(この|その|あの)(建物|家|校舎|ビル|お店|店|館|小屋)|建物/.test(text)) return 'building';
  if (/ここ|エリア|あたり|辺り|まわり|周り|周辺|一帯|区画|この(広場|場所|辺)/.test(text)) return 'area';
  if (/(この|その)(部品|物|もの)/.test(text)) return 'piece';
  return null;
}

// The local reading (no AI). Returns { action, unit, value, amount, dir, look } or { action: 'unknown' }.
export function readEditLocal(raw = '') {
  const text = String(raw || '').replace(/\s+/g, '').replace(/[０-９]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xfee0));
  const unit = unitWords(text) || 'auto';
  const out = (action, extra = {}) => ({ action, unit, value: null, amount: null, dir: null, look: null, ...extra, text: raw });
  if (!text) return out('unknown');
  const into = intoPart(text);
  // remove / fewer
  if (/(減らし|減らす|少なく|間引|まばらに)/.test(text)) return out('thin', { value: /木|森|林/.test(text) ? 'tree' : null });
  if (/(消し|消す|消去|なくし|無くし|なくす|取り除|撤去|どけ|壊し|取り壊|解体|更地に|空き地に)/.test(text)) return out('remove', { value: /空き地|更地/.test(text) ? 'empty' : null });
  // floors: N階建て, 2階を足して, 高く / 低く
  const storeys = text.match(/([0-9一二三四五六七八九十]+)階建て/);
  if (storeys) return out('floors', { amount: num(storeys[1]), unit: unit === 'auto' ? 'building' : unit });
  if (/(階|フロア)を?(足し|足す|増やし|加え|追加|上に|乗せ|のせ)|もう[1一]階/.test(text)) return out('floors', { amount: '+1', unit: unit === 'auto' ? 'building' : unit });
  if (/(階|フロア)を?(減らし|減らす|取っ|なくし)/.test(text)) return out('floors', { amount: '-1', unit: unit === 'auto' ? 'building' : unit });
  // bigger / smaller
  if (/(広げ|広く|大きく|拡げ|拡張|拡大|ひろく|伸ばし)/.test(text)) return out('resize', { amount: 'more' });
  if (/(狭め|狭く|小さく|縮め|縮小|せまく)/.test(text)) return out('resize', { amount: 'less' });
  if (/高く/.test(text) && !/(背の高い|高い木)/.test(text)) return out('floors', { amount: '+1', unit: unit === 'auto' ? 'building' : unit });
  if (/低く/.test(text)) return out('floors', { amount: '-1', unit: unit === 'auto' ? 'building' : unit });
  // turn: the entrance toward the road, or a quarter turn
  const facing = /(入口|入り口|玄関|正面|扉|ドア|門|表)/.test(text);
  if (facing && /(道|通り|広場|街|町)/.test(text)) return out('turn', { dir: 'path' });
  if (facing && /(スタート|こっち|手前)/.test(text)) return out('turn', { dir: 'start' });
  if (/(向きを|回して|回転|回す|反対向き|後ろ向き|横向き)/.test(text)) return out('turn', { dir: 'turn', amount: /反対|後ろ/.test(text) ? 2 : 1 });
  // move
  const way = text.match(/(奥|手前|左|右|北|南|東|西)/);
  if (way && /(へ|に|の方|側|寄せ|ずら|動か|移|下げ|置き直|離)/.test(text) && !/(左右|右側の家|左側の家)/.test(text)) {
    const dir = { 奥: 'back', 北: 'back', 手前: 'front', 南: 'front', 左: 'left', 西: 'left', 右: 'right', 東: 'right' }[way[1]];
    return out('move', { dir });
  }
  // look: material, colour, time of day, age (when no kind word is the target: "レンガの家に" is still a look)
  const look = LOOK_WORDS.find(([, re]) => re.test(text));
  const kindInto = into && (wordKind(into) || null);
  if (look && !(kindInto && !/レンガ|木造|石造/.test(into) && !look[1].test(into))) return out('look', { look: look[0] });
  // kind: the word before 「に」
  if (kindInto) return out('kind', { value: kindInto.id, kindOf: kindInto.of, unit: unit === 'auto' ? kindInto.of : unit });
  // add: 「〜を足して」「〜を置いて」「橋をかけて」「噴水を」
  if (/(足し|足す|足そう|加え|追加|置い|置く|置き|建て|作っ|作る|作り|かけ|架け|増やし|増やす|ほしい|欲しい|つけ|付け|生やし|植え)|を$|が(ほしい|欲しい)?$/.test(text)) {
    const what = findWord(text, ADD_WORDS);
    if (what) {
      const n = text.match(/([0-9一二三四五六七八九十]+)(本|つ|個|台|軒|棟|基|脚|か所|箇所)/);
      return out('add', { value: what.id, amount: n ? Math.min(12, num(n[1]) || 1) : /増やし|増やす|たくさん|いっぱい/.test(text) ? 'more' : null, unit: unit === 'auto' ? 'area' : unit });
    }
  }
  return out('unknown');
}
// which kind a word names: a room, a building or a place
export function wordKind(word = '') {
  const w = String(word);
  for (const [k, v] of ROOM_WORDS) if (w.endsWith(k) || w === k) return { id: v, of: 'room', word: k };
  for (const [id, v] of Object.entries(AREA_KINDS)) for (const x of v.words) if (w.endsWith(x)) return { id, of: 'area', word: x };
  for (const [id, v] of Object.entries(BUILDING_KINDS)) for (const x of v.words) if (w.endsWith(x)) return { id, of: 'building', word: x };
  return null;
}

// What can be asked, in a few lines (shown when a sentence is not understood)
export const EDIT_HELP = [
  '種類を変える：「この建物を学校に」「この部屋を図書室に」「このエリアを森に」',
  '足す：「ここに森を足して」「噴水を」「2階を足して」「橋をかけて」',
  '消す・減らす：「この建物を消して空き地に」「木を減らして」',
  '広げる・狭める：「この部屋を広げて」「この広場を大きく」「3階建てに」',
  '動かす・向き：「もっと奥へ」「入口を道の方へ」「向きを変えて」',
  '見た目：「レンガに」「白く」「ここを夜に」「古くして」',
];

// ---- the AI's reading (the same fields; the code still decides every place and size) ----
const KIND_IDS = [...new Set([...Object.keys(BUILDING_KINDS), ...Object.keys(ROOM_KINDS), ...Object.keys(AREA_KINDS)])];
const ADD_IDS = ADD_WORDS.map(([id]) => id);
export const EDIT_SCHEMA = {
  type: 'object',
  properties: {
    action: { type: 'string', enum: EDIT_ACTIONS },
    unit: { type: 'string', enum: EDIT_UNITS },
    value: { type: 'string' },
    amount: { type: 'string', enum: ['none', 'more', 'less', '+1', '-1', '1', '2', '3', '4', '5', '6', '8', '10'] },
    dir: { type: 'string', enum: ['none', ...EDIT_DIRS] },
    look: { type: 'string', enum: ['none', ...EDIT_LOOKS] },
  },
  required: ['action', 'unit', 'value', 'amount', 'dir', 'look'],
};
export function editPrompt(text, { selected = '', unitHint = '' } = {}) {
  return [
    'あなたはゲームのステージ編集の手伝いです。利用者は3Dのステージで一か所を選び、1文で「そこをどう変えるか」を頼みました。頼みを読み、何をどう変えるかだけをJSONで返してください。座標・大きさ・個数の位置は書きません（置く場所・大きさ・つなぎ方はプログラムが決めます）。',
    `選ばれている所: 「${selected || '（不明）'}」${unitHint ? `（${unitHint}）` : ''}`,
    `頼み: 「${text}」`,
    'action: kind=種類を変える（学校に・図書室に・森に） / add=足す（噴水を・橋をかけて・木を3本） / remove=消す / thin=減らす・間引く / resize=広げる(amount more)・狭める(amount less) / floors=階数（amount は 3 などの階数、または +1・-1） / move=動かす（dir） / turn=向きを変える（dir path=入口を道の方へ, start=スタートの方へ, turn=90度） / look=見た目（look） / unknown=読めない',
    'unit: 頼みが指す範囲。piece=その部品 / building=建物 / room=部屋 / area=そのあたり一帯 / auto=文に書いていない',
    'value: kindなら日本語の建物・部屋・場所の名前か既知の英語ID（例 手術室、ホテル、forest）。addなら既知の物のID（例 tree、fountain）。thinで木ならtree、removeで空き地ならempty、ほかはnone。種類の一覧は不要。',
    'dir: move なら back=奥 front=手前 left=左 right=右。look: brick=レンガ wood=木 stone=石 concrete=コンクリート glass=ガラス 色(white red blue yellow green black pink) 時間(night sunset morning day) old=古く new=新しく',
    '当てはまらない欄は none。',
  ].join('\n');
}
// The AI's answer into the same reading as readEditLocal (unknown values dropped; never trusted for anything else)
export function readEditAI(raw, text = '') {
  const source = raw && typeof raw === 'object' ? raw : {};
  const namedRoom=Object.entries(ROOM_KINDS).find(([,r])=>r.name===source.value)?.[0];
  const namedBuilding=Object.entries(BUILDING_KINDS).find(([,b])=>b.name===source.value||b.words.includes(source.value))?.[0];
  const namedArea=Object.entries(AREA_KINDS).find(([,a])=>a.name===source.value||a.words.includes(source.value))?.[0];
  const namedAddition=ADD_WORDS.find(([,words])=>words.includes(source.value))?.[0];
  const roomValue=indoorRoomKind(source.value)||namedRoom;
  const buildingValue=indoorBuildingKind(source.value)||namedBuilding;
  const named=source.unit==='building'?buildingValue||roomValue:source.unit==='area'?namedArea||roomValue||buildingValue:roomValue||buildingValue||namedArea;
  const a = {...source,value:named||namedAddition||source.value};
  const pick = (v, list) => (list.includes(v) ? v : null);
  const action = pick(a.action, EDIT_ACTIONS) || 'unknown';
  const value = a.value && a.value !== 'none' && (KIND_IDS.includes(a.value) || ADD_IDS.includes(a.value) || ['tree', 'empty'].includes(a.value)) ? a.value : null;
  const amount = a.amount && a.amount !== 'none' ? (/^\d+$/.test(a.amount) ? Number(a.amount) : a.amount) : null;
  const kindOf = action === 'kind' && value ? (a.unit==='building'&&BUILDING_KINDS[value]?'building':a.unit==='area'&&AREA_KINDS[value]?'area':ROOM_KINDS[value] ? 'room' : AREA_KINDS[value] ? 'area' : BUILDING_KINDS[value] ? 'building' : null) : null;
  return { action, unit: pick(a.unit, EDIT_UNITS) || 'auto', value, amount, dir: pick(a.dir, EDIT_DIRS), look: pick(a.look, EDIT_LOOKS), ...(kindOf ? { kindOf } : {}), text, ai: true };
}
// the building kinds a big building (one walked into) can be rebuilt as
export const INDOOR_KIND_OF = Object.fromEntries(Object.entries(BUILDING_KINDS).filter(([, v]) => v.indoor && BUILDINGS[v.indoor]).map(([id, v]) => [id, v.indoor]));
