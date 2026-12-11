import { SchemaType } from '@google/generative-ai';
import { CONCEPTS, conceptsInText } from './sensibility.js';

// The word table (sensibility.js) knows the words somebody wrote into it. A request in other words (喫茶店, 武家屋敷, 忍者屋敷) invokes
// nothing there, yet the AI that reads it knows at once that it means 和風 or カフェ. When the table found fewer than two feelings, one
// small request asks the model to name the concepts of that same list (ids only, at most six); selectModelContext then takes them as
// if the request had said them. The answer only reorders the candidates shown to the AI: it creates no object and no requirement,
// and any failure (a busy provider, a timeout, an unknown id) leaves the table's own selection, so a generation never fails on it.
export const MAX_FEELINGS = 6;
export const FEELING_IDS = CONCEPTS.map(concept => concept.id);
export const FEELINGS_SCHEMA = {
  type: SchemaType.OBJECT,
  properties: { concepts: { type: SchemaType.ARRAY, items: { type: SchemaType.STRING, enum: FEELING_IDS }, maxItems: MAX_FEELINGS } },
  required: ['concepts'],
};

export const feelingsPrompt = ({ request, theme = '' }) => {
  const list = CONCEPTS.filter(concept => concept.axis !== 'mood').map(concept => `${concept.id}=${concept.label}`).join(' / ');
  return `3Dの場面を作る依頼から、その依頼が感じさせる雰囲気・場所・様式・材質・用途に当てはまる概念を、次の一覧のidから最大${MAX_FEELINGS}つ選ぶ。依頼に出てくる物の名前ではなく、感じ方や場所の性質で選ぶ。当てはまるものが無ければ空の配列。\n概念: ${list}\n依頼: ${request}${theme ? `\nテーマ: ${theme}` : ''}`;
};

// Only a request the table left (almost) unread is worth one more request, and only a sensible length.
export function needsFeelingRead(request, theme = '') {
  const text = typeof request === 'string' ? request.trim() : '';
  if (text.length < 4 || text.length > 600) return false;
  return conceptsInText(`${text} ${theme || ''}`).invoked.size < 2;
}

export function cleanFeelings(value) {
  const ids = Array.isArray(value) ? value : [];
  return [...new Set(ids.filter(id => typeof id === 'string' && FEELING_IDS.includes(id)))].slice(0, MAX_FEELINGS);
}

// ask(prompt) sends the one request and returns the parsed JSON. A cancel (signal) is passed on; any other failure means "no help".
export async function readRequestFeelings({ request, theme = '', ask, signal }) {
  if (typeof ask !== 'function' || !needsFeelingRead(request, theme)) return [];
  try {
    signal?.throwIfAborted();
    return cleanFeelings((await ask(feelingsPrompt({ request, theme })))?.concepts);
  } catch (error) {
    if (signal?.aborted) throw signal.reason ?? error;
    return [];
  }
}
