// Names remain local. The AI sends ordinary strings, never catalog enums.
export const UNDERWATER_WORLDS = {
 coral: {name:'さんご礁',words:['さんご','珊瑚','サンゴ','coral','reef'],style:'coral',bed:'#d4b786',accent:'#f487ac'},
 wreck: {name:'沈没船',words:['沈没船','沈んだ船','shipwreck','wreck'],style:'ship',bed:'#806648',accent:'#e2bc72'},
 cave: {name:'海底洞窟',words:['海底洞窟','海中洞窟','submarine cave'],style:'cave',bed:'#586e8b',accent:'#89c9ea'},
 ruins: {name:'沈んだ都と遺跡',words:['沈んだ都','海底都市','海底遺跡','沈んだ遺跡','アトランティス','水中遺跡'],style:'ruins',bed:'#b1baa8',accent:'#84e0c2'},
 kelp: {name:'海藻の森',words:['海藻','昆布','こんぶ','kelp'],style:'kelp',bed:'#789956',accent:'#b6d86d'},
 abyss: {name:'深海の発光生物',words:['深海','発光生物','光る生き物','abyss'],style:'jelly',bed:'#7274a3',accent:'#e8a2f6'},
 ice: {name:'氷の下の海',words:['氷の下','氷海','流氷','under ice'],style:'ice',bed:'#b5d8e3',accent:'#bff6ff'},
 aquarium: {name:'水族館の大水槽',words:['水族館','水槽','aquarium'],style:'aquarium',bed:'#dccb94',accent:'#f3cf71'},
 vents: {name:'海底火山の熱水域',words:['海底火山','熱水','噴出孔','hydrothermal'],style:'vents',bed:'#6f6560',accent:'#f3a566'},
 forest: {name:'沈んだ森',words:['沈んだ森','水没林','水没した森'],style:'forest',bed:'#8a7762',accent:'#c3c16c'},
 mangrove: {name:'マングローブの根',words:['マングローブ','根の間','mangrove'],style:'roots',bed:'#a38a63',accent:'#b3d985'},
 village: {name:'湖底の古い村',words:['湖底','湖の底','古い村','水没した村'],style:'village',bed:'#b29b85',accent:'#e3c09a'},
};
// Axis-aligned graph templates; all positions are chosen by code, never AI.
export const UNDERWATER_SHAPES = {
 voyage:{name:'輪をたどる長い旅',words:['長い旅','長い水中','輪をたどる'],points:[[0,0],[1,0],[2,0],[3,0],[4,0],[5,0]]},
 ship:{name:'船内を折れ曲がって抜ける',words:['沈没船の中','船の中','船内','船室'],points:[[0,0],[2,0],[2,1],[0,1],[0,2],[3,2]]},
 valley:{name:'洞窟を下って上がる',words:['下って上が','下りて上が','谷底'],points:[[0,0],[1,0],[1,1],[2,1],[2,2],[3,2]],heights:[10,7,3,3,7,11]},
 columns:{name:'柱の間を縫う蛇行',words:['柱の間','縫う','蛇行'],points:[[0,0],[1,0],[1,1],[2,1],[2,0],[3,0],[3,1],[4,1]]},
 ascent:{name:'海底から水面へ登る',words:['水面へ','水面に向','海底から登'],points:[[0,0],[1,0],[1,1],[0,1],[0,2],[1,2]],heights:[2,4,6,8,10,13]},
 fork:{name:'分かれて合流する',words:['分かれて','分岐','合流'],points:[[0,0],[1,0],[1,1],[2,1],[2,0],[3,0]],branch:[[1,0],[1,-1],[2,-1],[2,0]]},
 spiral:{name:'四角い渦を巡る',words:['渦','らせん','螺旋'],points:[[0,0],[3,0],[3,3],[0,3],[0,1],[2,1],[2,2],[1,2]]},
 loop:{name:'環状の回廊を一周する',words:['一周','環状','回廊'],points:[[0,0],[2,0],[2,2],[0,2],[0,0],[-1,0]]},
 comb:{name:'入り江を往復する',words:['入り江','往復','くし形'],points:[[0,0],[0,2],[1,2],[1,0],[2,0],[2,2],[3,2],[3,0]]},
 terraces:{name:'段々の水中広場を渡る',words:['段々','段差','広場'],points:[[0,0],[1,0],[1,2],[2,2],[2,3],[4,3]],heights:[2,3,6,8,10,11]},
 cross:{name:'十字の水路を巡る',words:['十字','交差'],points:[[0,0],[0,1],[-1,1],[1,1],[0,1],[0,2]]},
 switchback:{name:'折り返す大きな水路',words:['折り返','つづら折り'],points:[[0,0],[4,0],[4,1],[0,1],[0,2],[4,2]]},
};

const match = (catalog, text) => Object.entries(catalog).filter(([id,v])=>id===text||v.name===text||v.words.some(w=>String(text).toLowerCase().includes(w))).sort((a,b)=>Math.max(...b[1].words.filter(w=>String(text).includes(w)).map(w=>w.length),0)-Math.max(...a[1].words.filter(w=>String(text).includes(w)).map(w=>w.length),0))[0]?.[0];
export const underwaterWorld = text => match(UNDERWATER_WORLDS,text);
export const underwaterShape = text => match(UNDERWATER_SHAPES,text);
// Complete route sentences work with every world's noun phrase.
export const UNDERWATER_ROUTE_TEXT = {
 voyage:'輪をたどって長い水路を泳ぎます。', ship:'折れ曲がる水路を泳いで抜けます。',
 valley:'水路を下ってから上がります。', columns:'曲がりくねった水路を泳ぎます。',
 ascent:'海底から水面へ向かって泳ぎます。', fork:'途中で分かれ、再び合流する水路を泳ぎます。',
 spiral:'渦を巻く水路に沿って泳ぎます。', loop:'輪になった水路を泳いで一周します。',
 comb:'入り江を行き来しながら泳ぎます。', terraces:'段々に高さが変わる水中の広場を泳いで渡ります。',
 cross:'十字に交わる水路を泳いで巡ります。', switchback:'大きく折り返す水路を泳ぎます。',
};
export function underwaterStory(worldId, shapeId) {
 const world=UNDERWATER_WORLDS[worldId]||UNDERWATER_WORLDS.coral;
 const setting=world.style==='ship'?'沈没船の中を泳いで進むコースです。':`${world.name}の水中コースです。`;
 return `${setting}${UNDERWATER_ROUTE_TEXT[shapeId]||UNDERWATER_ROUTE_TEXT.voyage}光る輪をたどり、金色のゴールを目指します。`;
}
export function wantsUnderwater(text='') {
 if(/水中(?:ステージ|のステージ)?(?:は|が|を)?(?:不要|なし|いらない|ではない)|水中ではな|泳がない/.test(text))return false;
 if(/水中ステージ|水中のステージ/.test(text)&&!/途中だけ|一部だけ|区間だけ/.test(text))return true;
 // A requested section continues to use water 87. Whole-world words opt in.
 if (/途中|区間|水中トンネル|潜水区間|水中の区間/.test(text) && !/全部|全体|ずっと|全編/.test(text)) return false;
 return /水中ステージ|水中のステージ|全部.{0,5}水中|全体.{0,5}水中|ずっと水中|全編水中|海の底を進|海底を進|海底洞窟|沈没船|underwater stage|underwater course|shipwreck/i.test(text);
}
