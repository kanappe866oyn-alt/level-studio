import LIBRARY from '../data/model_library.json' with {type:'json'};
const escape = text => text.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const digits={一:'1',二:'2',三:'3',四:'4',五:'5',六:'6',七:'7',八:'8',九:'9'};

// Literal catalogue names scope a quantity to that model, never to every tree or plant.
// Generic wording such as 木を3本 stays with the ordinary role-count extractor.
export function nativeVegetationCountSpans(request) {
  const normalized=request.replace(/[０-９]/g,c=>String.fromCharCode(c.charCodeAt(0)-0xfee0)).replace(/[一二三四五六七八九](?=\s*(?:個|本|株|つ))/g,c=>digits[c]);
  const results=[];
  for(const [key,info] of Object.entries(LIBRARY)) {
    const role=key.split('/')[0];
    if(!['plant','tree'].includes(role))continue;
    const pattern=new RegExp(`${escape(info.label)}(?:を|は|が|の数は|も)?\\s*(?:[^、。！？\\dをはが]{1,12}に)?\\s*(?<mod>ちょうど|合計|最低|少なくとも|最大|約|およそ)?\\s*(?<n>\\d+)\\s*(?:個|本|株|つ)\\s*(?<suffix>以上|以下|以内|まで|未満|程度|ほど|くらい|ぐらい|前後)?`,'g');
    for(const match of normalized.matchAll(pattern)) {
      if(/約|およそ/.test(match.groups.mod||'')||/程度|ほど|くらい|ぐらい|前後/.test(match.groups.suffix||''))continue;
      if(/^\s*(?:は)?(?:不要|置かない|使わない)/.test(normalized.slice(match.index+match[0].length)))continue;
      const {mod,suffix,n}=match.groups;
      const comparison=/以下|以内|まで|未満/.test(suffix||'')||mod==='最大'?'atMost':suffix==='以上'||/最低|少なくとも/.test(mod||'')?'atLeast':'exact';
      results.push({start:match.index,end:match.index+match[0].length,requirement:{kind:'count',role,targetRole:role,modelKeys:[key],value:Number(n)-(suffix==='未満'?1:0),comparison,evidence:request.slice(match.index,match.index+match[0].length)}});
    }
  }
  return results;
}
