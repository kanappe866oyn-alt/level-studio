const EXCLUSION_WORDS = /不要|いらない|使わない|含めない|配置しない|置かない|追加しない|実装しない|設けない|付けない/;
const INABILITY_WORDS = /できない|できません|再現でき|表現でき|未対応|非対応|未実装|不可|対応していません|難しい/;
const NEGATIVE_STATEMENT=/^(.+?)(?:は|が|を|も)?(?:不要|なし|無し|置かない|作らない|入れない|使わない)[。]?$/;
export function requestExclusionQuote(name,request=''){
  if(typeof name!=='string'||typeof request!=='string')return null;
  for(const clause of request.split(/(?<=[。！？\n])/)){
    const original=clause.trim(),matched=original.match(NEGATIVE_STATEMENT);if(!matched)continue;
    if(matched[1].split(/[、,・]|や|と/).map(s=>s.trim()).includes(name.trim()))return original;
  }
  return null;
}
// A pure exclusion is fulfilled by omission; an admitted inability stays visible.
// Bare labels are exclusions only when the actual request explicitly excludes them.
export const isExclusionNote = (value,request='') => typeof value==='string' && !INABILITY_WORDS.test(value) && (EXCLUSION_WORDS.test(value)||!!requestExclusionQuote(value,request));
