import { outdoorWorld } from './outdoorCatalog.js';
// Chapter 82. Words and equipment only; geometry and routes are solved locally.
// Each room's two pieces describe a different use, not a colour variant.
const roomRows = `
hotel_suite|スイートルーム|canopy|sofa
hotel_twin|ツイン客室|twinbed|wardrobe
hotel_single|シングル客室|luggage|bed
reception|フロント|bellcounter|cabinet
luggage_room|荷物預かり室|suitcases|shelf
laundry|洗濯室|washer|counter
linen_room|リネン室|linen|shelf
banquet|宴会場|banquet|table
boarding_gate|搭乗口|gate|bench
security_check|保安検査場|scanner|counter
baggage_claim|手荷物受取所|carousel|luggage
flight_control|管制室|radar|panel
checkin|チェックインカウンター|weighscale|counter
hangar|格納庫|wing|crate
fashion_shop|衣料品店|clothesrail|showcase
food_court|フードコート|foodstall|table
escalator_lobby|連絡ロビー|directory|bench
toy_shop|玩具店|toys|shelf
shoe_shop|靴売り場|shoes|bench
jewelry_shop|宝石店|jewels|showcase
platform|ホーム|platformsign|bench
ticket_gate|改札室|turnstile|counter
signal_room|信号室|signalboard|panel
train_cab|運転室|trainconsole|chair
basket_court|バスケットコート|basket|bench
equipment_store|体育器具庫|ballrack|shelf
training_room|トレーニング室|weights|bench
martial_room|武道場|dummy|rack
stage|舞台|curtain|spotlight
dressing_room|楽屋|mirror|wardrobe
orchestra_pit|オーケストラ室|musicstands|chair
lighting_room|照明操作室|lightdesk|panel
projection_room|映写室|projector|shelf
screening_room|上映室|screen|cinemaseats
ticket_office|チケット窓口|ticketwindow|counter
concession|売店カウンター|popcorn|counter
chemistry_lab|化学実験室|flasks|counter
biology_lab|生物実験室|microscope|tank
clean_room|クリーンルーム|glovebox|locker
test_chamber|試験室|testframe|panel
prison_cell|独房|barredbunk|stool
visiting_room|面会室|partitionphone|chair
guard_room|監視室|cctv|desk
prison_canteen|囚人食堂|fixedtable|bench
ship_bridge|操舵室|shipwheel|radar
ship_cabin|船室|portholebed|wardrobe
engine_bay|機関室|engine|pipes
galley|船の厨房|galley|counter
operating_room|手術室|operatingtable|monitor
examination|診察室|exambed|cabinet
pharmacy|薬局|medicine|counter
radiology|放射線室|ctscanner|panel
icu|集中治療室|intensivebed|monitor
dental_room|歯科診療室|dentalchair|cabinet
rehabilitation|リハビリ室|parallelbars|bench
courtroom|法廷|judgebench|pew
jury_room|陪審員室|jurytable|chair
hearing_room|審問室|witnessbox|desk
evidence_room|証拠保管室|evidence|shelf
vault|金庫室|vaultsafe|shelf
bank_counter|銀行窓口|teller|counter
atm_room|ATMコーナー|atm|bench
safe_deposit|貸金庫室|depositboxes|desk
arcade_floor|ゲームコーナー|arcade|stool
rhythm_room|音楽ゲーム室|rhythm|stool
prize_corner|クレーンゲーム室|claw|shelf
bowling_lane|ボウリングレーン|bowling|ballrack
billiard_room|ビリヤード室|billiard|rack
onsen_bath|大浴場|rockbath|bench
sauna|サウナ室|saunastove|bench
tatami_room|和室|futon|lowtable
tea_room|茶室|teahearth|shelf
ninja_training|忍者修行室|shuriken|dummy
hidden_room|隠し部屋|scrollchest|shelf
trap_room|からくり部屋|gearwall|crate
haunted_gallery|幽霊の回廊|brokenportrait|candelabra
seance_room|降霊室|seancetable|chair
attic_room|屋根裏部屋|trunk|rockinghorse
cockpit|コックピット|spaceconsole|chair
airlock|気密室|airlockwheel|locker
cryo_room|冷凍睡眠室|cryopod|panel
reactor_room|反応炉室|reactor|pipes
torpedo_room|魚雷室|torpedo|rack
sonar_room|ソナー室|sonar|chair
ballast_room|バラスト室|valves|pipes
burial_chamber|玄室|sarcophagus|urns
hieroglyph_room|壁画の間|hieroglyph|pillar
treasure_room|宝物室|treasure|showcase
maze_chamber|迷宮の間|obelisk|crate
crypt|納骨堂|ossuary|altar
choir_room|聖歌隊席|organ|pew
sacristy|聖具室|reliquary|wardrobe
assembly_line|組立ライン|assembly|counter
quality_room|品質検査室|caliper|desk
packing_room|梱包室|packing|crate
welding_room|溶接室|welding|screen
server_room|サーバー室|server|panel
cooling_room|冷却室|cooler|pipes
network_room|通信室|patchpanel|desk
ups_room|無停電電源室|batteries|panel
vet_exam|動物診察室|vettable|cabinet
kennel|入院ケージ室|kennels|counter
grooming|トリミング室|groomtable|tub
fire_garage|消防車庫|firetruck|rack
dispatch|指令室|dispatchboard|desk
hose_room|ホース乾燥室|hoses|locker
interview_room|取調室|interview|chair
police_armory|装備保管室|armory|locker
checkout|レジ室|checkout|counter
cold_store|冷蔵室|refrigerator|shelf
produce|青果売り場|produce|counter
butchery|精肉加工室|butcher|counter
music_room|音楽室|piano|musicstands
art_room|美術室|easel|shelf
craft_room|工作室|workbench|rack
computer_room|コンピューター室|computers|chair
science_room|理科室|skeleton|labbench
planetarium|プラネタリウム室|starprojector|cinemaseats
observatory|天体観測室|telescope|desk
greenhouse_room|栽培室|growbeds|counter
pottery|陶芸室|potterywheel|shelf
recording_room|録音室|microphone|piano
post_sorting|郵便仕分け室|mailboxes|counter
bakery_oven|製パン室|oven|counter
`;
export const INDOOR_ROOMS = Object.fromEntries(roomRows.trim().split('\n').map(line => {
 const [id,name,equipment,support] = line.trim().split('|');
 return [id,{name,equipment,support,furniture:[`indoor:${id}`,support],mark:`indoor:${id}`}];
}));

// Structural finishes: actual panels, ribs, recess frames or arches. All sit
// inside the existing walls or above standing headroom; they never fake a route.
const styleRows = `
hotel|ホテル式内装|panels|1.2|0.72|2.4
airport|空港式内装|ribs|2|0.18|2.9
mall|モール式内装|frames|2.4|0.9|2.6
metro|地下鉄式内装|tiles|0.6|0.32|1.8
sports|体育館式内装|battens|0.8|0.10|2.7
theatre|劇場式内装|drapes|1.6|0.6|2.8
cinema|映画館式内装|acoustic|0.8|0.55|2.5
research|研究所式内装|rails|1.4|0.12|2.0
prison|刑務所式内装|bars|0.4|0.07|2.5
ship|船内式内装|portholes|2|0.65|1.9
medical|手術棟式内装|tiles|0.4|0.22|2.2
court|裁判所式内装|panels|0.9|0.55|1.7
bank|銀行式内装|flutes|0.5|0.10|2.7
arcade|ゲームセンター式内装|zigzag|1.6|0.7|2.5
bowling|ボウリング式内装|stripes|0.7|0.1|1.7
onsen|温泉式内装|lattice|0.6|0.3|2.5
japanese|和風の格子内装|lattice|1.2|0.8|2.3
ninja|忍者式内装|battens|0.5|0.08|1.9
haunted|幽霊屋敷式内装|broken|1.1|0.5|2.6
spaceship|宇宙船式内装|hex|1.8|0.75|2.5
submarine|潜水艦式内装|ribs|1|0.15|2.4
egyptian|古代壁画内装|glyphs|1|0.5|2.5
labyrinth|迷宮式内装|blocks|1.4|0.8|2.3
cathedral|大聖堂式内装|arches|2|0.8|2.8
industrial|工業式内装|braces|2|0.12|2.6
datacenter|データセンター式内装|cable|1|0.15|2.7
veterinary|動物病院式内装|rails|0.8|0.18|1.3
firehouse|消防署式内装|stripes|1|0.16|2.3
police|警察署式内装|frames|1.3|0.7|2.1
retail|小売店式内装|pegboard|0.6|0.3|2.3
grocery|スーパー式内装|rails|0.6|0.2|1.0
astronomy|天文台式内装|stars|1.2|0.65|2.6
greenhouse|温室式内装|glazing|1|0.8|2.8
studio|スタジオ式内装|acoustic|0.5|0.3|1.8
`;
export const INDOOR_STYLES = Object.fromEntries(styleRows.trim().split('\n').map(line => {
 const [id,name,motif,gap,width,height] = line.split('|');
 return [id,{name,motif,gap:+gap,width:+width,height:+height,wall:'#dce0df',floor:'#a5a6a0',trim:'#506473',wood:'#8a6e51',metal:'#87949c',accent:['#587e97','#c7a466']}];
}));

// id | aliases | signature hall | mandatory rooms | finish | plan | floors | exterior
// The mandatory sets and profiles are hand-authored by building use.
const buildingRows = `
hotel|ホテル,ビジネスホテル|reception|hotel_twin,hotel_single,luggage_room|hotel|spine|2,3|canopy
airport|空港,エアポート|boarding_gate|security_check,baggage_claim,checkin|airport|spine|1,2|wing
mall|ショッピングモール,ショッピングセンター,モール|escalator_lobby|fashion_shop,food_court,toy_shop|mall|graph|2,3|clerestory
metro|地下鉄の駅,地下鉄駅,地下鉄|ticket_gate|platform,signal_room,ticket_office|metro|spine|1,1|vault
gymnasium|体育館,スポーツセンター|basket_court|equipment_store,locker_room,training_room|sports|graph|1,1|barrel
theater|劇場,シアター|stage|dressing_room,orchestra_pit,lighting_room|theatre|graph|1,2|pediment
cinema|映画館,シネマ|screening_room|projection_room,ticket_office,concession|cinema|graph|1,2|marquee
laboratory|研究所,研究棟|chemistry_lab|biology_lab,clean_room,test_chamber|research|spine|1,2|sawtooth
prison|刑務所,収容所|prison_canteen|prison_cell,visiting_room,guard_room|prison|spine|1,2|battlement
ship|船の中,船内,客船|ship_bridge|ship_cabin,engine_bay,galley|ship|spine|1,2|funnel
surgery|手術棟,外科病院|operating_room|icu,pharmacy,examination|medical|spine|1,2|cross
courthouse|裁判所,司法庁舎|courtroom|jury_room,hearing_room,evidence_room|court|graph|1,2|columns
bank|銀行|bank_counter|vault,atm_room,safe_deposit|bank|graph|1,2|entablature
arcade|ゲームセンター,ゲーセン|arcade_floor|rhythm_room,prize_corner,checkout|arcade|graph|1,1|neon
bowling|ボウリング場,ボーリング場|bowling_lane|billiard_room,locker_room,checkout|bowling|graph|1,1|lanterns
spa_inn|温泉旅館,温泉宿|onsen_bath|tatami_room,banquet,sauna|onsen|spine|1,2|hip
ninja_house|忍者屋敷,からくり屋敷|ninja_training|hidden_room,trap_room,tea_room|ninja|graph|1,2|ridge
haunted_house|幽霊屋敷,お化け屋敷,おばけ屋敷|haunted_gallery|seance_room,attic_room,crypt|haunted|graph|1,2|gables
spaceship|宇宙船,スターシップ|cockpit|airlock,cryo_room,reactor_room|spaceship|spine|1,2|antennae
submarine|潜水艦|sonar_room|torpedo_room,ballast_room,ship_cabin|submarine|spine|1,1|periscope
pyramid_inside|ピラミッド|burial_chamber|hieroglyph_room,treasure_room,crypt|egyptian|graph|1,1|pyramid
underground_maze|地下迷宮,地下ダンジョン|maze_chamber|crypt,treasure_room,trap_room|labyrinth|graph|1,1|buttress
cathedral|大聖堂|choir_room|sacristy,chapel,crypt|cathedral|graph|1,2|spires
production_plant|生産ライン,組立工場|assembly_line|quality_room,packing_room,welding_room|industrial|spine|1,1|vents
data_center|データセンター,データセンタ|server_room|cooling_room,network_room,ups_room|datacenter|spine|1,2|coolingtowers
vet|動物病院,獣医|vet_exam|kennel,grooming,pharmacy|veterinary|graph|1,1|paw
fire_station|消防署|fire_garage|dispatch,hose_room,locker_room|firehouse|spine|1,2|watchtower
police_station|警察署,交番|guard_room|interview_room,evidence_room,police_armory|police|spine|1,2|beacon
convenience|コンビニ,コンビニエンスストア|checkout|cold_store,shop_floor,storeroom|retail|graph|1,1|awning
supermarket|スーパーマーケット,スーパー|produce|checkout,cold_store,butchery|grocery|graph|1,1|loading
music_school|音楽学校,音楽院|music_room|recording_room,orchestra_pit,classroom|studio|spine|1,2|lyre
art_school|美術学校,美術大学|art_room|craft_room,pottery,gallery|studio|graph|1,2|northlight
observatory|天文台|observatory|planetarium,computer_room,network_room|astronomy|graph|1,2|dome
botanical_house|植物園の温室,温室の中|greenhouse_room|pottery,lab,shop_floor|greenhouse|graph|1,1|glazed
radio_station|ラジオ局,放送局|recording_room|dispatch,lighting_room,office|studio|spine|1,2|mast
post_office|郵便局|post_sorting|checkout,storeroom,office|retail|spine|1,2|letterbox
bakery_factory|製パン工場,パン工場|bakery_oven|packing_room,cold_store,quality_room|industrial|spine|1,1|chimneys
clinic|クリニック|examination|pharmacy,rehabilitation,office|medical|spine|1,1|porch
dental_clinic|歯科医院,歯医者|dental_room|examination,pharmacy,office|medical|graph|1,1|tooth
rehab_center|リハビリセンター|rehabilitation|training_room,ward,examination|sports|spine|1,2|terrace
concert_hall|コンサートホール,音楽ホール|orchestra_pit|stage,music_room,dressing_room|theatre|graph|1,2|shell
tea_house|茶屋,茶室のある建物|tea_room|tatami_room,kitchen,gallery|japanese|graph|1,1|irimi
dojo|道場,武道館|martial_room|locker_room,equipment_store,tea_room|japanese|graph|1,1|karahafu
science_museum|科学館|planetarium|science_room,test_chamber,gallery|astronomy|graph|1,2|oculus
recording_studio|レコーディングスタジオ,録音スタジオ|recording_room|music_room,lighting_room,lounge|studio|graph|1,1|stepped
television_studio|テレビ局,テレビスタジオ|stage|lighting_room,dressing_room,guard_room|studio|spine|1,2|dish
space_lab|宇宙研究所,宇宙研究施設|clean_room|cryo_room,reactor_room,biology_lab|spaceship|spine|1,2|solar
naval_base|海軍基地の建物,海軍施設|ship_bridge|sonar_room,torpedo_room,dispatch|ship|spine|1,2|conning
customs|税関|security_check|evidence_room,office,storeroom|airport|spine|1,2|gatehouse
embassy|大使館|reception|meeting_room,guard_room,banquet|court|graph|2,3|flagpoles
city_hall|市役所,役場|escalator_lobby|bank_counter,meeting_room,archive|court|spine|2,3|clock
university|大学の校舎,大学|science_room|computer_room,chemistry_lab,classroom|research|spine|2,3|colonnade
boarding_school|寄宿学校,全寮制学校|classroom|hotel_twin,music_room,dining|school|spine|2,3|dormer
retirement_home|老人ホーム,介護施設|rehabilitation|ward,dining,onsen_bath|hotel|spine|1,2|veranda
ski_lodge|スキーロッジ,山のロッジ|fire_garage|hotel_twin,equipment_store,dining|hotel|graph|1,2|alpine
mining_office|鉱山事務所,鉱山施設|dispatch|equipment_store,machine_room,locker_room|industrial|spine|1,2|headframe
pottery_workshop|陶芸工房|pottery|bakery_oven,gallery,shop_floor|japanese|graph|1,1|kiln
`;
export const INDOOR_BUILDINGS = Object.fromEntries(buildingRows.trim().split('\n').map(line => {
 const [id,words,hall,rooms,style,layout,floors,exterior] = line.split('|');
 return [id,{id,name:words.split(',')[0].replace(/の中$/,''),words:words.split(','),hall,rooms:rooms.split(','),style,layout,floors:floors.split(',').map(Number),exterior}];
}));
const words = Object.values(INDOOR_BUILDINGS).flatMap(b => b.words.map(w => [w,b.id])).sort((a,b) => b[0].replace(/の中$/,'').length-a[0].replace(/の中$/,'').length);
export function indoorBuildingWord(text='') {
 // A school with a gym is still a school; a hospital's theatre is still a hospital.
 const t=String(text);
 if (/学校|校舎/.test(t) && !/音楽学校|美術学校|寄宿学校|全寮制学校|大学/.test(t)) return null;
 if (/病院/.test(t) && !/動物病院|外科病院/.test(t)) return null;
 return words.find(([w])=>t.includes(w))?.[1] || null;
}
// A landmark in a town/desert or on a ship's deck is an outdoor request.
// Short building names default to their inside; explicit "inside" always wins.
export function indoorBuildingRequest(text='') {
 const t=String(text),id=indoorBuildingWord(t);if(!id)return null;
 const b=INDOOR_BUILDINGS[id];
 if(b.words.some(w=>new RegExp(w+'の?(?:中(?!庭)|内部|なか)').test(t)||(/の中$|船内$/.test(w)&&t.includes(w)))||/館内|室内|屋内/.test(t))return id;
 if(outdoorWorld(t))return null;
 const rest=b.words.reduce((s,w)=>s.split(w).join(''),t);
 return /外観|外側|外から|まわり|周り|周辺|敷地|街|町|村|集落|港|砂漠|オアシス|甲板|遊園地|テーマパーク|公園|広場|中庭|庭園|校庭|街並み/.test(rest)?null:id;
}
export function indoorRoomKind(value) {
 if(typeof value!=='string') return null;
 if(Object.hasOwn(INDOOR_ROOMS,value)) return value;
 return Object.entries(INDOOR_ROOMS).find(([,r])=>r.name===value)?.[0] || null;
}
export function indoorBuildingKind(value) {
 if(typeof value!=='string') return null;
 if(Object.hasOwn(INDOOR_BUILDINGS,value)) return value;
 return Object.values(INDOOR_BUILDINGS).find(b=>b.name===value)?.id || words.find(([w])=>w===value)?.[1] || null;
}
// Only 31 new halls. Each is also a real room with its own equipment.
export const INDOOR_HALL_IDS = ['reception','boarding_gate','escalator_lobby','ticket_gate','basket_court','stage','screening_room','chemistry_lab','prison_canteen','ship_bridge','operating_room','courtroom','bank_counter','arcade_floor','bowling_lane','onsen_bath','ninja_training','haunted_gallery','cockpit','sonar_room','burial_chamber','maze_chamber','choir_room','assembly_line','server_room','vet_exam','fire_garage','guard_room','checkout','produce','planetarium'];
export const indoorRoomWords = Object.entries(INDOOR_ROOMS).map(([id,r])=>[id,new RegExp(r.name)]);
