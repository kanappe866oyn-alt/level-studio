// Display names are separate from the keys used for seeded details and rebuilding.
const MOTIF_NAMES = {
 reeds:'葦',stumps:'切り株',boardwalk:'木道',roots:'木の根',palms:'ヤシの木',mudbanks:'泥の岸',birches:'白樺',boulders:'大きな岩',flowers:'花',canopy:'木の茂み',glaciers:'氷河',icebergs:'氷山',pines:'針葉樹',ashcones:'火山灰の山',basalt:'黒い岩',deadtrees:'枯れ木',terraces:'段々の地面',cypresses:'糸杉',arcades:'アーチの通路',fishracks:'魚の干し棚',timberframes:'木組みの家',tents:'テント',domes:'丸屋根',stelae:'石碑',thatch:'草ぶき屋根',rainroofs:'雨よけ',bamboos:'竹',dunes:'砂丘',brokenarches:'崩れたアーチ',waterwheels:'水車',turbines:'風力発電機',airships:'飛行船',masts:'柱とマスト',gantries:'作業用の足場',craters:'クレーター',antennas:'アンテナ',battlements:'城壁',tanks:'タンク',viaducts:'高架橋',aqueducts:'水道橋',quarries:'切り出した石',obelisks:'石の塔',yurts:'ゲル',neons:'ネオン看板',pipes:'配管',rockets:'ロケット',tidepools:'潮だまり',breakwaters:'防波堤',corals:'さんご',solar:'太陽光パネル',theatres:'観客席',geysers:'間欠泉',lotuses:'蓮',icicles:'つらら',clouds:'雲',crystals:'結晶',ribs:'大きな骨',hedgerows:'生け垣',windmills:'風車',derricks:'石油のくみ上げ塔',chimneys:'煙突',rockarches:'岩のアーチ',honeycombs:'蜂の巣',lightningrods:'避雷針',reflectors:'鏡',redwoods:'大きな針葉樹',acacias:'アカシア',baobabs:'バオバブ',mossmounds:'苔の丘',mesas:'平らな岩山',peaks:'山の頂',blossoms:'花の咲く木',sunflowers:'ひまわり',bareorchard:'果樹',auroras:'オーロラ',mushrooms:'きのこ',giantlotuses:'大きな蓮',invertedroots:'垂れ下がる根',glassshards:'ガラスのかけら',wrecks:'沈んだ船',
};
export function pieceDisplayName(name, label) {
 let text=String(name||label||'部品');
 text=text.replace(/組み立てた町の地形/g,'町の地面');
 text=text.replace(/^(\d+)\.\s*/, '$1番目の');
 const turn=text.match(/^(登り階段|曲がり角)(\d+)$/);
 if(turn)return `${Number(turn[2])}番目の区間の${turn[1]}`;
 const route=text.match(/^(通路|コースターのレール)(\d+)_\d+_\d+$/);
 if(route){const n=Number(route[2]);return `${n===0?'スタート':`${n}番目と${n+1}番目の間` }の${route[1]}`;}
 text=text.replace(/景物/g,'飾り').replace(/外縁/g,'端').replace(/^.+の海底の端$/,'海底の端');
 // Coordinate fragments are private keys. Keep the part's descriptive label.
 if(/\d+[_:,]\d+|\b(?:swim|route|cell|piece|module)\d+/i.test(text))text=String(label||text.replace(/\d+(?:[_:,]\d+)+/g,''));
 text=text.replace(/B\s*2/gi,'地下2階').replace(/B\s*1/gi,'地下1階')
  .replace(/FPS/g,'対戦').replace(/NPC/g,'人形').replace(/Aチーム/g,'赤チーム').replace(/Bチーム/g,'青チーム')
  .replace(/([ABC])サイト/g,(_,letter)=>`${{A:'1',B:'2',C:'3'}[letter]}番目の目標地点`)
  .replace(/[a-z]+/gi,word=>MOTIF_NAMES[word]||'飾り');
 text=text.replace(/([\p{L}ー）])(\d+)(?=の|（|・|\s|$)/gu,(_,noun,n)=>`${noun}（${Number(n)}番目）`);
 return text.replace(/_/g,'の');
}

// Cover and requested scenery can be appended after stageToObjects.
// Finish those names too, without replacing objects or invalidating the checked walk map.
export function finishPieceNames(objects) {
 for(const o of objects){
  const name=pieceDisplayName(o.name,o.diorama?.title);
  if(o.diorama){
   if(o.role==='diorama'&&!o.diorama.sourceName)o.diorama.sourceName=o.name;
   if(o.diorama.title)o.diorama.title=pieceDisplayName(o.diorama.title);
  }
  o.name=name;
 }
 return objects;
}
